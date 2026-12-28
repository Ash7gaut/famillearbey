// Logistique : choses à apporter, covoiturage, couchages.
// Les capacités sont garanties par les triggers de la migration 018 (409 CAPACITY_FULL).
import { supabase } from '../config/supabase.js';
import {
  check,
  fetchChild,
  forbidden,
  integer,
  invalid,
  loadContext,
  manages,
  oneOf,
  optionalText,
  optionalTime,
  requiredDate,
  requiredText,
  requireNotCancelled,
  requireOpen,
  requireOrganizer,
  type Actor,
  type AttendeeRow,
  type Context,
} from './cousinadeShared.js';

type Input = Record<string, unknown>;

const CATEGORIES = ['savory', 'sweet', 'drinks', 'equipment', 'other'] as const;

/** En mode `partial` (PATCH), seuls les champs fournis sont validés. */
function parseFields(input: Input, partial: boolean, parsers: Record<string, (value: unknown) => unknown>): Input {
  const out: Input = {};
  for (const [key, parse] of Object.entries(parsers)) {
    if (!partial || input[key] !== undefined) out[key] = parse(input[key]);
  }
  if (Object.keys(out).length === 0) throw invalid('Rien à modifier');
  return out;
}

const parseItem = (input: Input, partial: boolean) =>
  parseFields(input, partial, {
    label: (v) => requiredText(v, 'libellé', 120),
    category: (v) => oneOf(v ?? 'other', CATEGORIES, 'catégorie'),
    quantity: (v) => integer(v ?? 1, 'quantité', 1, 99),
  });

const parseRide = (input: Input, partial: boolean) =>
  parseFields(input, partial, {
    direction: (v) => oneOf(v, ['outbound', 'return'] as const, 'sens'),
    from_place: (v) => requiredText(v, 'lieu', 150),
    ride_date: (v) => requiredDate(v, 'date'),
    ride_time: (v) => optionalTime(v, 'heure'),
    seats: (v) => integer(v, 'places', 1, 8),
    note: (v) => optionalText(v, 'note', 300),
  });

const parseLodging = (input: Input, partial: boolean) =>
  parseFields(input, partial, {
    name: (v) => requiredText(v, 'nom', 120),
    capacity: (v) => integer(v, 'capacité', 1, 200),
    address: (v) => optionalText(v, 'adresse', 300),
    note: (v) => optionalText(v, 'note', 500),
  });

async function itemContext(cousinadeId: string, actor: Actor): Promise<Context> {
  const ctx = await loadContext(cousinadeId, actor);
  requireNotCancelled(ctx);
  return ctx;
}

async function openContext(cousinadeId: string, actor: Actor): Promise<Context> {
  const ctx = await loadContext(cousinadeId, actor);
  requireOpen(ctx);
  return ctx;
}

async function lodgingContext(cousinadeId: string, actor: Actor): Promise<Context> {
  const ctx = await openContext(cousinadeId, actor);
  requireOrganizer(ctx);
  return ctx;
}

async function editableItem(ctx: Context, itemId: string): Promise<void> {
  const item = await fetchChild<{ created_by: string | null }>(ctx, 'cousinade_items', itemId);
  if (!ctx.canManage && item.created_by !== ctx.actor.id) throw forbidden('Seul son auteur peut modifier ce besoin');
}

async function editableRide(ctx: Context, rideId: string): Promise<void> {
  const ride = await fetchChild<{ driver_id: string }>(ctx, 'cousinade_rides', rideId);
  if (!ctx.canManage && ride.driver_id !== ctx.actor.id) throw forbidden('Seul le conducteur peut modifier ce trajet');
}

/** Présence qui peut occuper une place (« oui » ou « peut-être »). */
async function presentAttendee(ctx: Context, attendeeId: string): Promise<AttendeeRow> {
  const attendee = await fetchChild<AttendeeRow>(ctx, 'cousinade_attendees', attendeeId);
  if (attendee.status === 'no') throw invalid('Cette personne ne vient pas à la cousinade');
  return attendee;
}

export const cousinadeLogisticsService = {
  async addItem(cousinadeId: string, actor: Actor, input: Input): Promise<void> {
    await itemContext(cousinadeId, actor);
    const item = parseItem(input, false);
    check(await supabase.from('cousinade_items').insert({ ...item, cousinade_id: cousinadeId, created_by: actor.id }));
  },

  async updateItem(cousinadeId: string, actor: Actor, itemId: string, input: Input): Promise<void> {
    await editableItem(await itemContext(cousinadeId, actor), itemId);
    check(await supabase.from('cousinade_items').update(parseItem(input, true)).eq('id', itemId));
  },

  async removeItem(cousinadeId: string, actor: Actor, itemId: string): Promise<void> {
    await editableItem(await itemContext(cousinadeId, actor), itemId);
    check(await supabase.from('cousinade_items').delete().eq('id', itemId));
  },

  /** « Je m'en occupe » : ma quantité (0 = retirer). */
  async claimItem(cousinadeId: string, actor: Actor, itemId: string, quantity: unknown): Promise<void> {
    const ctx = await itemContext(cousinadeId, actor);
    await fetchChild(ctx, 'cousinade_items', itemId);
    const value = integer(quantity, 'quantité', 0, 99);
    if (value === 0) {
      check(await supabase.from('cousinade_item_claims').delete().eq('item_id', itemId).eq('member_id', actor.id));
      return;
    }
    check(
      await supabase
        .from('cousinade_item_claims')
        .upsert({ item_id: itemId, member_id: actor.id, quantity: value }, { onConflict: 'item_id,member_id' }),
    );
  },

  async addRide(cousinadeId: string, actor: Actor, input: Input): Promise<void> {
    await openContext(cousinadeId, actor);
    const ride = parseRide(input, false);
    check(await supabase.from('cousinade_rides').insert({ ...ride, cousinade_id: cousinadeId, driver_id: actor.id }));
  },

  async updateRide(cousinadeId: string, actor: Actor, rideId: string, input: Input): Promise<void> {
    await editableRide(await openContext(cousinadeId, actor), rideId);
    check(await supabase.from('cousinade_rides').update(parseRide(input, true)).eq('id', rideId));
  },

  async removeRide(cousinadeId: string, actor: Actor, rideId: string): Promise<void> {
    await editableRide(await openContext(cousinadeId, actor), rideId);
    check(await supabase.from('cousinade_rides').delete().eq('id', rideId));
  },

  async addPassenger(cousinadeId: string, actor: Actor, rideId: string, attendeeId: string): Promise<void> {
    const ctx = await openContext(cousinadeId, actor);
    const ride = await fetchChild<{ driver_id: string }>(ctx, 'cousinade_rides', rideId);
    const attendee = await presentAttendee(ctx, attendeeId);
    if (!ctx.canManage && !manages(attendee, actor)) throw forbidden('Tu ne peux pas inscrire cette personne');
    if (attendee.member_id === ride.driver_id) throw invalid('Le conducteur est déjà dans la voiture');
    check(
      await supabase
        .from('cousinade_ride_passengers')
        .upsert({ ride_id: rideId, attendee_id: attendeeId }, { onConflict: 'ride_id,attendee_id', ignoreDuplicates: true }),
    );
  },

  async removePassenger(cousinadeId: string, actor: Actor, rideId: string, attendeeId: string): Promise<void> {
    const ctx = await openContext(cousinadeId, actor);
    const ride = await fetchChild<{ driver_id: string }>(ctx, 'cousinade_rides', rideId);
    const attendee = await fetchChild<AttendeeRow>(ctx, 'cousinade_attendees', attendeeId);
    if (!ctx.canManage && ride.driver_id !== actor.id && !manages(attendee, actor)) {
      throw forbidden('Tu ne peux pas retirer cette personne');
    }
    check(await supabase.from('cousinade_ride_passengers').delete().eq('ride_id', rideId).eq('attendee_id', attendeeId));
  },

  async addLodging(cousinadeId: string, actor: Actor, input: Input): Promise<void> {
    await lodgingContext(cousinadeId, actor);
    const lodging = parseLodging(input, false);
    check(await supabase.from('cousinade_lodgings').insert({ ...lodging, cousinade_id: cousinadeId }));
  },

  async updateLodging(cousinadeId: string, actor: Actor, lodgingId: string, input: Input): Promise<void> {
    const ctx = await lodgingContext(cousinadeId, actor);
    await fetchChild(ctx, 'cousinade_lodgings', lodgingId);
    check(await supabase.from('cousinade_lodgings').update(parseLodging(input, true)).eq('id', lodgingId));
  },

  async removeLodging(cousinadeId: string, actor: Actor, lodgingId: string): Promise<void> {
    const ctx = await lodgingContext(cousinadeId, actor);
    await fetchChild(ctx, 'cousinade_lodgings', lodgingId);
    check(await supabase.from('cousinade_lodgings').delete().eq('id', lodgingId));
  },

  /** Installe une personne dans un couchage (la déplace si elle en avait un). */
  async addGuest(cousinadeId: string, actor: Actor, lodgingId: string, attendeeId: string): Promise<void> {
    const ctx = await openContext(cousinadeId, actor);
    await fetchChild(ctx, 'cousinade_lodgings', lodgingId);
    const attendee = await presentAttendee(ctx, attendeeId);
    if (!ctx.canManage && !manages(attendee, actor)) throw forbidden('Tu ne peux pas installer cette personne');
    check(
      await supabase
        .from('cousinade_lodging_guests')
        .upsert({ lodging_id: lodgingId, attendee_id: attendeeId }, { onConflict: 'attendee_id' }),
    );
  },

  async removeGuest(cousinadeId: string, actor: Actor, lodgingId: string, attendeeId: string): Promise<void> {
    const ctx = await openContext(cousinadeId, actor);
    await fetchChild(ctx, 'cousinade_lodgings', lodgingId);
    const attendee = await fetchChild<AttendeeRow>(ctx, 'cousinade_attendees', attendeeId);
    if (!ctx.canManage && !manages(attendee, actor)) throw forbidden('Tu ne peux pas retirer cette personne');
    check(await supabase.from('cousinade_lodging_guests').delete().eq('lodging_id', lodgingId).eq('attendee_id', attendeeId));
  },
};

// Lecture d'une cousinade : une requête PostgREST avec embeds, puis les membres cités en une fois.
import { supabase } from '../config/supabase.js';
import type {
  Answer,
  CousinadeDetail,
  CousinadeSummary,
  Item,
  PersonRef,
  Ride,
} from '../types/cousinade.js';
import { computeBudget } from './cousinadeBudget.js';
import {
  answeredSelf,
  dbError,
  isOpen,
  isUuid,
  manages,
  notFound,
  phaseOf,
  type Actor,
  type AttendeeRow,
  type Context,
  type CousinadeRow,
} from './cousinadeShared.js';

const DETAIL_SELECT = `*,
  cousinade_organizers(member_id, created_at),
  cousinade_poll_options(*, cousinade_poll_votes(member_id, value, created_at)),
  cousinade_attendees(*),
  cousinade_items(*, cousinade_item_claims(member_id, quantity, created_at)),
  cousinade_rides(*, cousinade_ride_passengers(attendee_id, created_at)),
  cousinade_lodgings(*, cousinade_lodging_guests(attendee_id, created_at)),
  cousinade_tasks(*),
  cousinade_program(*),
  cousinade_announcements(*),
  cousinade_expenses(*)`;

type Created = { created_at: string };

interface DetailRow extends CousinadeRow {
  cousinade_organizers: ({ member_id: string } & Created)[];
  cousinade_poll_options: (Created & {
    id: string;
    kind: 'date' | 'place';
    start_date: string | null;
    end_date: string | null;
    place_name: string | null;
    place_address: string | null;
    cousinade_poll_votes: ({ member_id: string; value: Answer } & Created)[];
  })[];
  cousinade_attendees: (AttendeeRow & Created)[];
  cousinade_items: (Created & {
    id: string;
    label: string;
    category: Item['category'];
    quantity: number;
    created_by: string | null;
    cousinade_item_claims: ({ member_id: string; quantity: number } & Created)[];
  })[];
  cousinade_rides: (Created & {
    id: string;
    direction: Ride['direction'];
    driver_id: string;
    from_place: string;
    ride_date: string;
    ride_time: string | null;
    seats: number;
    note: string | null;
    cousinade_ride_passengers: ({ attendee_id: string } & Created)[];
  })[];
  cousinade_lodgings: (Created & {
    id: string;
    name: string;
    capacity: number;
    address: string | null;
    note: string | null;
    cousinade_lodging_guests: ({ attendee_id: string } & Created)[];
  })[];
  cousinade_tasks: (Created & {
    id: string;
    title: string;
    due_date: string | null;
    assignee_id: string | null;
    done_at: string | null;
  })[];
  cousinade_program: (Created & {
    id: string;
    day: string;
    start_time: string;
    end_time: string | null;
    title: string;
    place: string | null;
    description: string | null;
  })[];
  cousinade_announcements: (Created & { id: string; body: string; author_id: string | null })[];
  cousinade_expenses: (Created & {
    id: string;
    kind: 'expense' | 'reimbursement';
    label: string;
    amount_cents: number;
    paid_by: string | null;
    paid_to: string | null;
    created_by: string | null;
  })[];
}

type MemberRow = PersonRef & { phone: string | null };

const hhmm = (time: string | null) => time?.slice(0, 5) ?? null;
const byCreation = <T extends Created>(rows: T[]) => [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at));
const sortBy = <T>(rows: T[], key: (row: T) => string) => [...rows].sort((a, b) => key(a).localeCompare(key(b), 'fr'));

async function fetchMembers(row: DetailRow): Promise<Map<string, MemberRow>> {
  const ids = new Set<string | null>([
    row.created_by,
    ...row.cousinade_organizers.map((o) => o.member_id),
    ...row.cousinade_poll_options.flatMap((o) => o.cousinade_poll_votes.map((v) => v.member_id)),
    ...row.cousinade_attendees.flatMap((a) => [a.member_id, a.responded_by]),
    ...row.cousinade_items.flatMap((i) => i.cousinade_item_claims.map((c) => c.member_id)),
    ...row.cousinade_rides.map((r) => r.driver_id),
    ...row.cousinade_tasks.map((t) => t.assignee_id),
    ...row.cousinade_announcements.map((a) => a.author_id),
    ...row.cousinade_expenses.flatMap((e) => [e.paid_by, e.paid_to]),
  ]);
  const wanted = [...ids].filter((id): id is string => id !== null);
  if (wanted.length === 0) return new Map();
  const { data, error } = await supabase
    .from('family_members')
    .select('id, first_name, last_name, photo_url, phone')
    .in('id', wanted);
  if (error) throw dbError(error);
  return new Map((data as MemberRow[]).map((m) => [m.id, m]));
}

export async function getDetail(cousinadeId: string, actor: Actor): Promise<CousinadeDetail> {
  if (!isUuid(cousinadeId)) throw notFound('Cousinade introuvable');
  const { data, error } = await supabase.from('cousinades').select(DETAIL_SELECT).eq('id', cousinadeId).maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw notFound('Cousinade introuvable');
  const row = data as unknown as DetailRow;
  const members = await fetchMembers(row);

  const person = (id: string | null): PersonRef | null => {
    const m = id ? members.get(id) : undefined;
    return m ? { id: m.id, first_name: m.first_name, last_name: m.last_name, photo_url: m.photo_url } : null;
  };
  const known = (id: string) => person(id) as PersonRef; // FK NOT NULL : le membre existe.

  const canManage =
    actor.is_admin || row.created_by === actor.id || row.cousinade_organizers.some((o) => o.member_id === actor.id);
  const ctx: Context = { row, actor, canManage, phase: phaseOf(row) };
  const open = isOpen(ctx);
  const writable = ctx.phase !== 'cancelled';
  const own = (createdBy: string | null) => canManage || createdBy === actor.id;

  const organizerIds = [
    ...new Set([row.created_by, ...byCreation(row.cousinade_organizers).map((o) => o.member_id)]),
  ].filter((id): id is string => !!id && members.has(id));

  const budget = computeBudget(row.cousinade_attendees, row.cousinade_expenses);

  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    phase: ctx.phase,
    start_date: row.start_date,
    end_date: row.end_date,
    start_time: hhmm(row.start_time),
    place_name: row.place_name,
    place_address: row.place_address,
    created_by: row.created_by,
    practical_info: row.practical_info,
    rsvp_deadline: row.rsvp_deadline,
    cancel_reason: row.cancel_reason,
    whatsapp_group_id: row.whatsapp_group_id,
    album_id: row.album_id,
    can_manage: canManage,
    can_delete: actor.is_admin || row.created_by === actor.id,
    organizers: organizerIds.map((id) => ({ ...known(id), phone: members.get(id)!.phone })),
    poll_options: byCreation(row.cousinade_poll_options).map((o) => ({
      id: o.id,
      kind: o.kind,
      start_date: o.start_date,
      end_date: o.end_date,
      place_name: o.place_name,
      place_address: o.place_address,
      votes: byCreation(o.cousinade_poll_votes).map((v) => ({ member: known(v.member_id), value: v.value })),
      my_vote: o.cousinade_poll_votes.find((v) => v.member_id === actor.id)?.value ?? null,
    })),
    attendees: byCreation(row.cousinade_attendees).map((a) => ({
      id: a.id,
      member: person(a.member_id),
      guest_name: a.guest_name,
      status: a.status,
      is_child: a.is_child,
      diet: a.diet,
      nights: a.nights,
      note: a.note,
      responded_by: person(a.responded_by),
      arrived_at: a.arrived_at,
      share: Number(a.share),
      can_edit: open && (canManage || manages(a, actor) || (a.member_id !== null && !answeredSelf(a))),
    })),
    items: sortBy(row.cousinade_items, (i) => `${i.category} ${i.label}`).map((i) => ({
      id: i.id,
      label: i.label,
      category: i.category,
      quantity: i.quantity,
      claimed: i.cousinade_item_claims.reduce((sum, c) => sum + c.quantity, 0),
      claims: byCreation(i.cousinade_item_claims).map((c) => ({ member: known(c.member_id), quantity: c.quantity })),
      my_quantity: i.cousinade_item_claims.find((c) => c.member_id === actor.id)?.quantity ?? 0,
      can_edit: writable && own(i.created_by),
    })),
    rides: sortBy(row.cousinade_rides, (r) => `${r.direction} ${r.ride_date} ${r.ride_time ?? ''}`).map((r) => ({
      id: r.id,
      direction: r.direction,
      driver: known(r.driver_id),
      from_place: r.from_place,
      ride_date: r.ride_date,
      ride_time: hhmm(r.ride_time),
      seats: r.seats,
      note: r.note,
      passenger_ids: byCreation(r.cousinade_ride_passengers).map((p) => p.attendee_id),
      can_edit: open && own(r.driver_id),
    })),
    lodgings: sortBy(row.cousinade_lodgings, (l) => l.name).map((l) => ({
      id: l.id,
      name: l.name,
      capacity: l.capacity,
      address: l.address,
      note: l.note,
      guest_ids: byCreation(l.cousinade_lodging_guests).map((g) => g.attendee_id),
    })),
    // Échéance la plus proche d'abord, sans échéance à la fin.
    tasks: sortBy(row.cousinade_tasks, (t) => `${t.due_date ?? '9999'} ${t.created_at}`).map((t) => ({
      id: t.id,
      title: t.title,
      due_date: t.due_date,
      assignee: person(t.assignee_id),
      done: t.done_at !== null,
      can_edit: writable && canManage,
      can_toggle: writable && own(t.assignee_id),
    })),
    program: sortBy(row.cousinade_program, (p) => `${p.day} ${p.start_time}`).map((p) => ({
      id: p.id,
      day: p.day,
      start_time: p.start_time.slice(0, 5),
      end_time: hhmm(p.end_time),
      title: p.title,
      place: p.place,
      description: p.description,
    })),
    announcements: byCreation(row.cousinade_announcements)
      .reverse()
      .map((a) => ({ id: a.id, body: a.body, author: person(a.author_id), created_at: a.created_at })),
    expenses: byCreation(row.cousinade_expenses)
      .reverse()
      .map((e) => ({
        id: e.id,
        kind: e.kind,
        label: e.label,
        amount_cents: e.amount_cents,
        paid_by: person(e.paid_by),
        paid_to: person(e.paid_to),
        created_at: e.created_at,
        can_edit: own(e.created_by),
      })),
    budget: {
      total_cents: budget.total_cents,
      adults: budget.adults,
      children: budget.children,
      full_share_cents: budget.full_share_cents,
      total_shares: budget.total_shares,
      balances: budget.balances.map(({ member_id, ...balance }) => ({ member: known(member_id), ...balance })),
      transfers: budget.transfers.map((t) => ({
        from: known(t.from_id),
        to: known(t.to_id),
        amount_cents: t.amount_cents,
      })),
    },
  };
}

type SummaryRow = CousinadeRow & {
  cousinade_organizers: { member_id: string }[];
  cousinade_attendees: { member_id: string | null; status: Answer }[];
};

/** Liste : fiche, compteur et ma réponse, sans les rubriques. */
export async function listSummaries(actor: Actor): Promise<CousinadeSummary[]> {
  const { data, error } = await supabase
    .from('cousinades')
    .select(
      `id, title, description, status, start_date, end_date, start_time, place_name, place_address, created_by,
       cousinade_organizers(member_id), cousinade_attendees(member_id, status)`,
    )
    .order('start_date', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: false });
  if (error) throw dbError(error);

  return (data as unknown as SummaryRow[]).map(({ cousinade_organizers, cousinade_attendees, ...row }) => ({
    ...row,
    start_time: hhmm(row.start_time),
    phase: phaseOf(row),
    yes_count: cousinade_attendees.filter((a) => a.status === 'yes').length,
    my_status: cousinade_attendees.find((a) => a.member_id === actor.id)?.status ?? null,
    can_manage:
      actor.is_admin || row.created_by === actor.id || cousinade_organizers.some((o) => o.member_id === actor.id),
  }));
}

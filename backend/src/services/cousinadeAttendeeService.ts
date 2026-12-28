// Réponses (soi, proches sans compte, invités) et pointage des arrivées.
import { supabase } from '../config/supabase.js';
import {
  answeredSelf,
  assertMembersExist,
  check,
  dbError,
  fetchChild,
  forbidden,
  integer,
  invalid,
  isUuid,
  loadContext,
  manages,
  notFound,
  oneOf,
  optionalText,
  requiredText,
  requireOpen,
  type Actor,
  type AttendeeRow,
  type Context,
} from './cousinadeShared.js';

const MAX_ATTENDEES_PER_REQUEST = 50;

interface Entry {
  existing?: AttendeeRow;
  values: Partial<AttendeeRow>;
}

/** Retrouve la réponse visée (par id ou par membre) et valide les champs fournis. */
function parseEntry(raw: unknown, rows: AttendeeRow[]): Entry {
  if (!raw || typeof raw !== 'object') throw invalid('Réponse invalide');
  const input = raw as Record<string, unknown>;
  const memberId = input.member_id ?? null;
  if (memberId !== null && !isUuid(memberId)) throw invalid('Personne introuvable');

  let existing: AttendeeRow | undefined;
  if (input.id) {
    existing = rows.find((r) => r.id === input.id);
    if (!existing) throw notFound('Réponse introuvable');
    if (memberId && memberId !== existing.member_id) throw invalid('La personne d’une réponse ne change pas');
  } else if (memberId) {
    existing = rows.find((r) => r.member_id === memberId);
  }

  const values: Partial<AttendeeRow> = { status: oneOf(input.status, ['yes', 'maybe', 'no'] as const, 'réponse') };
  if (input.is_child !== undefined) {
    if (typeof input.is_child !== 'boolean') throw invalid('Valeur « enfant » invalide');
    values.is_child = input.is_child;
  }
  if (input.diet !== undefined) values.diet = optionalText(input.diet, 'régime', 200);
  if (input.note !== undefined) values.note = optionalText(input.note, 'note', 300);
  if (input.nights !== undefined) values.nights = integer(input.nights, 'nuits', 0, 30);

  if (input.share !== undefined) {
    if (![0, 0.5, 1].includes(input.share as number)) throw invalid('Part des frais invalide (0, 0,5 ou 1)');
    values.share = input.share as number;
  }

  const isMember = existing ? existing.member_id !== null : memberId !== null;
  if (isMember) {
    if (input.guest_name) throw invalid('Indique un membre ou un invité, pas les deux');
    if (!existing) values.member_id = memberId as string;
  } else if (!existing || input.guest_name !== undefined) {
    values.guest_name = requiredText(input.guest_name, 'nom de l’invité', 100);
  }

  return { existing, values };
}

/** Enfants (liens « parent » de l'arbre) dont le membre est le parent. */
async function childrenOf(memberId: string): Promise<Set<string>> {
  const { data, error } = await supabase
    .from('relationships')
    .select('related_member_id')
    .eq('relationship_type', 'parent')
    .eq('member_id', memberId);
  if (error) throw dbError(error);
  return new Set((data ?? []).map((r) => r.related_member_id as string));
}

function canAnswer(ctx: Context, row: AttendeeRow): boolean {
  if (ctx.canManage || manages(row, ctx.actor)) return true;
  // Un membre qui n'a pas répondu lui-même peut être aidé par n'importe qui ; un invité, non.
  return row.member_id !== null && !answeredSelf(row);
}

export const cousinadeAttendeeService = {
  /** Création ou mise à jour en lot. Tout est validé avant la première écriture. */
  async upsert(cousinadeId: string, actor: Actor, list: unknown): Promise<void> {
    const ctx = await loadContext(cousinadeId, actor);
    requireOpen(ctx);
    if (!Array.isArray(list) || list.length === 0 || list.length > MAX_ATTENDEES_PER_REQUEST) {
      throw invalid('Liste de réponses invalide');
    }

    const { data, error } = await supabase.from('cousinade_attendees').select('*').eq('cousinade_id', cousinadeId);
    if (error) throw dbError(error);
    const entries = list.map((raw) => parseEntry(raw, data as AttendeeRow[]));

    const targets = entries.map((e) => e.existing?.id ?? e.values.member_id).filter(Boolean);
    if (new Set(targets).size !== targets.length) throw invalid('Une personne figure deux fois');
    if (entries.some((e) => e.existing && !canAnswer(ctx, e.existing))) {
      throw forbidden('Seuls la personne et les organisateurs peuvent modifier cette réponse');
    }
    await assertMembersExist(entries.map((e) => e.values.member_id ?? null));

    const children = await childrenOf(actor.id);
    const inserts: Partial<AttendeeRow>[] = [];
    const updates: Entry[] = [];
    for (const { existing, values } of entries) {
      const memberId = existing ? existing.member_id : (values.member_id ?? null);
      const isChild = values.is_child ?? existing?.is_child ?? false;
      // Répondre pour soi protège la réponse ; un parent qui répond pour son enfant porte sa part ;
      // sinon on garde le premier répondant.
      const takesOver = memberId === actor.id || (isChild && memberId !== null && children.has(memberId));
      const respondedBy = takesOver ? actor.id : (existing?.responded_by ?? actor.id);
      if (existing) {
        updates.push({ existing, values: { ...values, responded_by: respondedBy } });
      } else {
        // Mêmes clés sur chaque ligne : PostgREST mettrait NULL aux colonnes absentes d'un lot.
        inserts.push({
          cousinade_id: cousinadeId,
          member_id: memberId,
          guest_name: values.guest_name ?? null,
          status: values.status,
          is_child: values.is_child ?? false,
          diet: values.diet ?? null,
          nights: values.nights ?? 0,
          note: values.note ?? null,
          share: values.share ?? 1,
          responded_by: respondedBy,
        });
      }
    }
    // Les insertions d'abord : ce sont elles qui peuvent échouer (doublon concurrent).
    if (inserts.length > 0) check(await supabase.from('cousinade_attendees').insert(inserts));
    for (const { existing, values } of updates) {
      check(await supabase.from('cousinade_attendees').update(values).eq('id', existing!.id));
    }
  },

  async remove(cousinadeId: string, actor: Actor, attendeeId: string): Promise<void> {
    const ctx = await loadContext(cousinadeId, actor);
    requireOpen(ctx);
    const attendee = await fetchChild<AttendeeRow>(ctx, 'cousinade_attendees', attendeeId);
    if (!ctx.canManage && !manages(attendee, actor)) throw forbidden('Tu ne peux pas retirer cette réponse');
    check(await supabase.from('cousinade_attendees').delete().eq('id', attendeeId));
  },

  async setArrival(cousinadeId: string, actor: Actor, attendeeId: string, arrived: unknown): Promise<void> {
    const ctx = await loadContext(cousinadeId, actor);
    requireOpen(ctx);
    const attendee = await fetchChild<AttendeeRow>(ctx, 'cousinade_attendees', attendeeId);
    if (!ctx.canManage && !manages(attendee, actor)) throw forbidden('Tu ne peux pas pointer cette personne');
    if (typeof arrived !== 'boolean') throw invalid('Valeur invalide');
    const arrived_at = arrived ? (attendee.arrived_at ?? new Date().toISOString()) : null;
    check(await supabase.from('cousinade_attendees').update({ arrived_at }).eq('id', attendeeId));
  },
};

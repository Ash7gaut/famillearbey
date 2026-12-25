// Fiche d'une cousinade : création, modification, statut, suppression.
import { supabase } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import type { Album } from '../types/index.js';
import { assertAlbumAccess } from './albumAccessService.js';
import { whatsappGroupService } from './whatsappGroupService.js';
import {
  assertDateRange,
  assertMembersExist,
  check,
  dbError,
  forbidden,
  invalid,
  isUuid,
  loadContext,
  notFound,
  oneOf,
  optionalDate,
  optionalText,
  optionalTime,
  requiredText,
  requireNotCancelled,
  requireOrganizer,
  type Actor,
  type CousinadeRow,
} from './cousinadeShared.js';

const MAX_ORGANIZERS = 20;

export type FicheInput = Record<string, unknown>;

/** Valide les champs fournis (les absents ne sont pas touchés). */
function parseFiche(input: FicheInput): Partial<CousinadeRow> {
  const patch: Partial<CousinadeRow> = {};
  if (input.title !== undefined) patch.title = requiredText(input.title, 'titre', 100);
  if (input.description !== undefined) patch.description = optionalText(input.description, 'description', 2000);
  if (input.start_date !== undefined) patch.start_date = optionalDate(input.start_date, 'date de début');
  if (input.end_date !== undefined) patch.end_date = optionalDate(input.end_date, 'date de fin');
  if (input.start_time !== undefined) patch.start_time = optionalTime(input.start_time, 'heure');
  if (input.place_name !== undefined) patch.place_name = optionalText(input.place_name, 'lieu', 150);
  if (input.place_address !== undefined) patch.place_address = optionalText(input.place_address, 'adresse', 300);
  if (input.practical_info !== undefined) patch.practical_info = optionalText(input.practical_info, 'infos pratiques', 2000);
  if (input.rsvp_deadline !== undefined) patch.rsvp_deadline = optionalDate(input.rsvp_deadline, 'date limite');
  if (input.child_share !== undefined) {
    if (![0, 0.5, 1].includes(input.child_share as number)) throw invalid('Part enfant invalide (0, 0,5 ou 1)');
    patch.child_share = input.child_share as number;
  }
  return patch;
}

/** Cohérence des dates et champs exigés par une cousinade confirmée. */
function assertCoherent(row: Partial<CousinadeRow>): void {
  assertDateRange(row.start_date, row.end_date);
  if (row.status === 'confirmed' && (!row.start_date || !row.end_date || !row.place_name)) {
    throw invalid('Une cousinade confirmée a une date de début, une date de fin et un lieu');
  }
}

/** Liens vers un groupe et un album : seulement ceux que l'acteur peut voir (404 sinon). */
async function parseLinks(input: FicheInput, actor: Actor, current?: CousinadeRow): Promise<Partial<CousinadeRow>> {
  const patch: Partial<CousinadeRow> = {};

  if (input.whatsapp_group_id !== undefined) {
    const id = input.whatsapp_group_id || null;
    if (id !== null && typeof id !== 'string') throw invalid('Groupe invalide');
    if (id && id !== current?.whatsapp_group_id) await whatsappGroupService.assertAccess(id, actor);
    patch.whatsapp_group_id = id;
  }

  if (input.album_id !== undefined) {
    const id = input.album_id || null;
    if (id !== null && typeof id !== 'string') throw invalid('Album invalide');
    if (id && id !== current?.album_id) {
      if (!isUuid(id)) throw notFound('Album introuvable');
      const { data, error } = await supabase.from('albums').select('*').eq('id', id).maybeSingle();
      if (error) throw dbError(error);
      if (!data) throw notFound('Album introuvable');
      await assertAlbumAccess(data as Album, actor.id);
    }
    patch.album_id = id;
  }

  return patch;
}

async function parseOrganizerIds(value: unknown): Promise<string[] | undefined> {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > MAX_ORGANIZERS || !value.every(isUuid)) {
    throw invalid("Liste d'organisateurs invalide");
  }
  await assertMembersExist(value);
  return [...new Set(value)];
}

/** Remplace les co-organisateurs ; le créateur le reste toujours. */
async function saveOrganizers(cousinadeId: string, creatorId: string | null, ids: string[]): Promise<void> {
  const all = [...new Set(creatorId ? [creatorId, ...ids] : ids)];
  if (all.length > 0) {
    check(
      await supabase.from('cousinade_organizers').upsert(
        all.map((member_id) => ({ cousinade_id: cousinadeId, member_id })),
        { onConflict: 'cousinade_id,member_id', ignoreDuplicates: true },
      ),
    );
  }
  let removal = supabase.from('cousinade_organizers').delete().eq('cousinade_id', cousinadeId);
  if (all.length > 0) removal = removal.not('member_id', 'in', `(${all.join(',')})`);
  check(await removal);
}

export const cousinadeService = {
  /** Crée une cousinade (tout utilisateur connecté). Renvoie son id. */
  async create(actor: Actor, input: FicheInput): Promise<string> {
    const fiche = {
      ...parseFiche({ ...input, title: input.title ?? null }),
      ...(await parseLinks(input, actor)),
    };
    assertCoherent(fiche);
    const organizerIds = (await parseOrganizerIds(input.organizer_ids)) ?? [];

    const { data, error } = await supabase
      .from('cousinades')
      .insert({ ...fiche, created_by: actor.id })
      .select('id')
      .single();
    if (error) throw dbError(error);
    await saveOrganizers(data.id, actor.id, organizerIds);
    return data.id;
  },

  async update(cousinadeId: string, actor: Actor, input: FicheInput): Promise<void> {
    const ctx = await loadContext(cousinadeId, actor);
    requireNotCancelled(ctx);
    requireOrganizer(ctx);

    const patch = { ...parseFiche(input), ...(await parseLinks(input, actor, ctx.row)) };
    assertCoherent({ ...ctx.row, ...patch });
    const organizerIds = await parseOrganizerIds(input.organizer_ids);

    if (Object.keys(patch).length > 0) {
      check(await supabase.from('cousinades').update(patch).eq('id', cousinadeId));
    } else if (!organizerIds) {
      throw invalid('Rien à modifier');
    }
    if (organizerIds) await saveOrganizers(cousinadeId, ctx.row.created_by, organizerIds);
  },

  /** Confirmer, repasser en préparation ou annuler (organisateurs). */
  async setStatus(cousinadeId: string, actor: Actor, input: FicheInput): Promise<void> {
    const ctx = await loadContext(cousinadeId, actor);
    requireOrganizer(ctx);
    const status = oneOf(input.status, ['planning', 'confirmed', 'cancelled'] as const, 'statut');
    assertCoherent({ ...ctx.row, status });
    const cancel_reason = status === 'cancelled' ? optionalText(input.cancel_reason, 'motif', 500) : null;
    check(await supabase.from('cousinades').update({ status, cancel_reason }).eq('id', cousinadeId));
  },

  /** Supprime la cousinade — créateur ou admin. */
  async remove(cousinadeId: string, actor: Actor): Promise<void> {
    const ctx = await loadContext(cousinadeId, actor);
    if (!actor.is_admin && ctx.row.created_by !== actor.id) {
      throw forbidden('Seul le créateur de la cousinade peut la supprimer');
    }
    const { error } = await supabase.from('cousinades').delete().eq('id', cousinadeId);
    if (error) throw new AppError(500, error.message, 'DB_ERROR');
  },
};

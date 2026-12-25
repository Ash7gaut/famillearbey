// Socle commun des services cousinade : validation, erreurs, contexte et droits.
import { supabase } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import type { CousinadePhase } from '../types/cousinade.js';
import type { Actor } from './whatsappGroupService.js';

export type { Actor };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const MAX_DURATION_DAYS = 30;

export interface CousinadeRow {
  id: string;
  title: string;
  description: string | null;
  status: 'planning' | 'confirmed' | 'cancelled';
  start_date: string | null;
  end_date: string | null;
  start_time: string | null;
  place_name: string | null;
  place_address: string | null;
  practical_info: string | null;
  rsvp_deadline: string | null;
  child_share: number;
  whatsapp_group_id: string | null;
  album_id: string | null;
  cancel_reason: string | null;
  created_by: string | null;
  created_at: string;
}

export interface Context {
  row: CousinadeRow;
  actor: Actor;
  /** Organisateur, créateur ou admin. */
  canManage: boolean;
  phase: CousinadePhase;
}

export function invalid(message: string): AppError {
  return new AppError(400, message, 'VALIDATION_ERROR');
}

export function forbidden(message = 'Action réservée aux organisateurs'): AppError {
  return new AppError(403, message, 'FORBIDDEN');
}

export function notFound(message = 'Élément introuvable'): AppError {
  return new AppError(404, message, 'NOT_FOUND');
}

/** Traduit les erreurs PostgREST, dont celles levées par les triggers de la migration 018. */
export function dbError(error: { message: string; code?: string }): AppError {
  if (error.message.includes('CAPACITY_FULL')) return new AppError(409, "Il n'y a plus assez de place", 'CAPACITY_FULL');
  if (error.message.includes('ATTENDEE_UNAVAILABLE')) return invalid('Cette personne ne vient pas à la cousinade');
  if (error.message.includes('RIDE_CONFLICT')) return invalid('Un passager a déjà un trajet dans ce sens');
  // Violations de contrainte (doublon, clé étrangère, CHECK).
  if (error.code?.startsWith('23')) return invalid('Données invalides ou déjà enregistrées');
  return new AppError(500, error.message, 'DB_ERROR');
}

export function check({ error }: { error: { message: string; code?: string } | null }): void {
  if (error) throw dbError(error);
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

export function requiredText(value: unknown, field: string, max: number): string {
  const text = optionalText(value, field, max);
  if (!text) throw invalid(`Champ « ${field} » requis`);
  return text;
}

export function optionalText(value: unknown, field: string, max: number): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') throw invalid(`Champ « ${field} » invalide`);
  const text = value.trim();
  if (text.length > max) throw invalid(`Champ « ${field} » trop long (${max} caractères max)`);
  return text || null;
}

export function optionalDate(value: unknown, field: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  const time = typeof value === 'string' && DATE_RE.test(value) ? Date.parse(`${value}T00:00:00Z`) : NaN;
  // Rejette les dates inexistantes (31 février).
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== value) throw invalid(`Champ « ${field} » invalide`);
  return value as string;
}

export function requiredDate(value: unknown, field: string): string {
  const date = optionalDate(value, field);
  if (!date) throw invalid(`Champ « ${field} » requis`);
  return date;
}

export function optionalTime(value: unknown, field: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !TIME_RE.test(value)) throw invalid(`Champ « ${field} » invalide`);
  return value.slice(0, 5);
}

export function integer(value: unknown, field: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw invalid(`Champ « ${field} » invalide (${min} à ${max})`);
  }
  return value;
}

export function oneOf<T extends string>(value: unknown, values: readonly T[], field: string): T {
  if (!values.includes(value as T)) throw invalid(`Champ « ${field} » invalide`);
  return value as T;
}

export async function assertMembersExist(memberIds: (string | null)[]): Promise<void> {
  const ids = [...new Set(memberIds.filter((id): id is string => id !== null))];
  if (ids.length === 0) return;
  if (!ids.every(isUuid)) throw invalid('Personne introuvable');
  const { data, error } = await supabase.from('family_members').select('id').in('id', ids);
  if (error) throw dbError(error);
  if ((data ?? []).length !== ids.length) throw invalid('Personne introuvable');
}

/** Fin après le début, 30 jours d'écart au plus (contraintes de la migration 018). */
export function assertDateRange(start: string | null | undefined, end: string | null | undefined): void {
  if (!end) return;
  if (!start || end < start) throw invalid('La date de fin doit suivre la date de début');
  if ((Date.parse(end) - Date.parse(start)) / 86_400_000 > MAX_DURATION_DAYS) {
    throw invalid(`Une cousinade dure ${MAX_DURATION_DAYS} jours au maximum`);
  }
}

/** Phase calculée, jour courant à l'heure de Paris. */
export function phaseOf(row: Pick<CousinadeRow, 'status' | 'start_date' | 'end_date'>): CousinadePhase {
  if (row.status === 'cancelled') return 'cancelled';
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  // Dates dépassées : passée, même si elle n'a jamais été confirmée.
  const lastDay = row.end_date ?? row.start_date;
  if (lastDay && lastDay < today) return 'past';
  if (row.status === 'planning') return 'planning';
  if (row.start_date && row.start_date <= today) return 'live';
  return 'confirmed';
}

export async function loadContext(cousinadeId: string, actor: Actor): Promise<Context> {
  if (!isUuid(cousinadeId)) throw notFound('Cousinade introuvable');
  const { data, error } = await supabase
    .from('cousinades')
    .select('*, cousinade_organizers(member_id)')
    .eq('id', cousinadeId)
    .maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw notFound('Cousinade introuvable');
  const { cousinade_organizers, ...row } = data as CousinadeRow & { cousinade_organizers: { member_id: string }[] };
  const canManage =
    actor.is_admin || row.created_by === actor.id || cousinade_organizers.some((o) => o.member_id === actor.id);
  return { row, actor, canManage, phase: phaseOf(row) };
}

export function requireOrganizer(ctx: Context): void {
  if (!ctx.canManage) throw forbidden();
}

/** Annulée : lecture seule (le budget, le statut et la suppression n'appellent pas cette garde). */
export function requireNotCancelled(ctx: Context): void {
  if (ctx.phase === 'cancelled') throw new AppError(409, 'La cousinade est annulée', 'CLOSED');
}

export function isOpen(ctx: Context): boolean {
  return ctx.phase !== 'cancelled' && (ctx.phase !== 'past' || ctx.canManage);
}

/** Réponses, votes, trajets et couchages : fermés après la cousinade, sauf pour les organisateurs. */
export function requireOpen(ctx: Context): void {
  requireNotCancelled(ctx);
  if (!isOpen(ctx)) throw new AppError(409, 'La cousinade est passée', 'CLOSED');
}

export type ChildTable =
  | 'cousinade_poll_options'
  | 'cousinade_attendees'
  | 'cousinade_items'
  | 'cousinade_rides'
  | 'cousinade_lodgings'
  | 'cousinade_tasks'
  | 'cousinade_program'
  | 'cousinade_announcements'
  | 'cousinade_expenses';

/** Sous-ressource appartenant bien à la cousinade, sinon 404. */
export async function fetchChild<T>(ctx: Context, table: ChildTable, id: string): Promise<T> {
  if (!isUuid(id)) throw notFound();
  const { data, error } = await supabase.from(table).select('*').eq('id', id).eq('cousinade_id', ctx.row.id).maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw notFound();
  return data as T;
}

export interface AttendeeRow {
  id: string;
  cousinade_id: string;
  member_id: string | null;
  guest_name: string | null;
  status: 'yes' | 'maybe' | 'no';
  is_child: boolean;
  diet: string | null;
  nights: number;
  note: string | null;
  responded_by: string | null;
  arrived_at: string | null;
}

/** La personne a répondu elle-même : seuls elle et les organisateurs touchent à sa réponse. */
export function answeredSelf(attendee: AttendeeRow): boolean {
  return attendee.member_id !== null && attendee.responded_by === attendee.member_id;
}

/** Soi-même, ou une personne dont on gère la réponse. */
export function manages(attendee: AttendeeRow, actor: Actor): boolean {
  return attendee.member_id === actor.id || (attendee.responded_by === actor.id && !answeredSelf(attendee));
}

import { supabase } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import { isIsoDate } from '../utils/dates.js';
import type { FamilyMember } from '../types/index.js';

export interface EventRow {
  id: string;
  title: string;
  description: string | null;
  location: string | null;
  start_date: string;
  end_date: string | null;
  created_by: string | null;
}

function invalid(message: string): AppError {
  return new AppError(400, message, 'VALIDATION_ERROR');
}

/** Valide le corps de POST / PATCH et renvoie les colonnes à écrire. */
function parseEventInput(body: unknown) {
  const input = (body ?? {}) as Record<string, unknown>;
  const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
  // Tronquées à 10 caractères : accepte aussi l'ancien format horodaté.
  const day = (value: unknown) => text(value).slice(0, 10);

  const title = text(input.title);
  if (!title) throw invalid("Donnez un titre à l'événement.");

  const start = day(input.start_date);
  if (!isIsoDate(start)) throw invalid('Date invalide.');

  const hasEnd = input.end_date !== undefined && input.end_date !== null && input.end_date !== '';
  const end = hasEnd ? day(input.end_date) : start;
  if (!isIsoDate(end)) throw invalid('Date invalide.');
  if (end < start) throw invalid('La fin doit être après le début.');

  return {
    title,
    description: text(input.description) || null,
    location: text(input.location) || null,
    start_date: `${start}T00:00:00.000Z`,
    end_date: end === start ? null : `${end}T23:59:59.999Z`,
  };
}

/** L'événement, si le membre en est le créateur ou un admin. */
async function getManageableEvent(id: string, member: FamilyMember): Promise<EventRow> {
  const { data: event, error } = await supabase.from('events').select('*').eq('id', id).single();

  if (error || !event) throw new AppError(404, 'Événement introuvable', 'NOT_FOUND');

  if (!member.is_admin && event.created_by !== member.id) {
    throw new AppError(403, 'Vous ne pouvez pas modifier cet événement', 'FORBIDDEN');
  }

  return event;
}

export const eventService = {
  /** Événements qui touchent la plage (dates « YYYY-MM-DD » déjà validées). */
  async getBetween(from: string, to: string): Promise<EventRow[]> {
    const { data, error } = await supabase
      .from('events')
      .select('*')
      .lte('start_date', `${to}T23:59:59.999Z`)
      .or(`end_date.gte.${from},and(end_date.is.null,start_date.gte.${from})`)
      .order('start_date', { ascending: true });

    if (error) throw new AppError(500, error.message, 'DB_ERROR');
    return data ?? [];
  },

  async create(input: unknown, member: FamilyMember) {
    const { data, error } = await supabase
      .from('events')
      .insert({ ...parseEventInput(input), created_by: member.id })
      .select()
      .single();

    if (error) throw new AppError(400, error.message, 'DB_ERROR');
    return data;
  },

  async update(id: string, input: unknown, member: FamilyMember): Promise<void> {
    await getManageableEvent(id, member);
    const { error } = await supabase.from('events').update(parseEventInput(input)).eq('id', id);
    if (error) throw new AppError(500, error.message, 'DB_ERROR');
  },

  async delete(id: string, member: FamilyMember): Promise<void> {
    await getManageableEvent(id, member);
    const { error } = await supabase.from('events').delete().eq('id', id);
    if (error) throw new AppError(500, error.message, 'DB_ERROR');
  },
};

import { supabase } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import { filterAlbumsForViewer } from './albumAccessService.js';
import { familyMemberService } from './familyMemberService.js';
import { eventService } from './eventService.js';
import type {
  CalendarAlbum,
  CalendarBirthday,
  CalendarCousinade,
  CalendarData,
  CalendarEvent,
  CalendarPerson,
} from '../types/calendar.js';
import type { Album, FamilyMember } from '../types/index.js';

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Anniversaires d'une date dans la plage ; le 29 février tombe le 28 les années non bissextiles. */
function yearlyOccurrences(date: string, from: string, to: string): { year: number; date: string }[] {
  const monthDay = date.slice(5, 10);
  const result: { year: number; date: string }[] = [];
  for (let year = Number(from.slice(0, 4)); year <= Number(to.slice(0, 4)); year += 1) {
    const day = monthDay === '02-29' && !isLeapYear(year) ? '02-28' : monthDay;
    const occurrence = `${year}-${day}`;
    if (occurrence >= from && occurrence <= to) result.push({ year, date: occurrence });
  }
  return result;
}

function byDateThenName(dateA: string, nameA: string, dateB: string, nameB: string): number {
  return dateA.localeCompare(dateB) || nameA.localeCompare(nameB, 'fr');
}

/** Cousinades datées et non annulées qui touchent la plage. */
async function getCousinadesBetween(from: string, to: string): Promise<CalendarCousinade[]> {
  const { data, error } = await supabase
    .from('cousinades')
    .select('id, title, status, start_date, end_date, place_name')
    .neq('status', 'cancelled')
    .lte('start_date', to)
    .or(`end_date.gte.${from},and(end_date.is.null,start_date.gte.${from})`);

  if (error) throw new AppError(500, error.message, 'DB_ERROR');

  return (data ?? [])
    .map((c) => ({ ...c, end_date: c.end_date ?? c.start_date }) as CalendarCousinade)
    .sort((a, b) => byDateThenName(a.start_date, a.title, b.start_date, b.title));
}

export const calendarService = {
  async getRange(from: string, to: string, viewer?: FamilyMember): Promise<CalendarData> {
    const [members, eventRows, albumRows, cousinades] = await Promise.all([
      familyMemberService.getAll(),
      eventService.getBetween(from, to),
      supabase
        .from('albums')
        .select('id, title, event_date, cover_url, visibility, created_by')
        .not('event_date', 'is', null)
        .then(({ data, error }) => {
          if (error) throw new AppError(500, error.message, 'DB_ERROR');
          return (data ?? []) as Album[];
        }),
      getCousinadesBetween(from, to),
    ]);

    const visibleAlbums = await filterAlbumsForViewer(albumRows, viewer?.id);
    const albums: CalendarAlbum[] = visibleAlbums
      .flatMap((album) => {
        if (!album.event_date) return [];
        const albumYear = Number(album.event_date.slice(0, 4));
        return yearlyOccurrences(album.event_date, from, to)
          .filter(({ year }) => year >= albumYear)
          .map(({ year, date }) => ({
            id: album.id,
            title: album.title,
            cover_url: album.cover_url ?? null,
            date,
            years_ago: year - albumYear,
          }));
      })
      .sort((a, b) => byDateThenName(a.date, a.title, b.date, b.title));

    const birthdays: CalendarBirthday[] = members
      .flatMap((member) => {
        if (!member.is_alive || !member.birth_date) return [];
        const birthYear = Number(member.birth_date.slice(0, 4));
        // Année de naissance masquée : ni âge, ni occurrence exclue qui la laisserait deviner.
        const hideYear = member.birth_date_display === 'day_month';
        return yearlyOccurrences(member.birth_date, from, to)
          .filter(({ year }) => hideYear || year > birthYear)
          .map(({ year, date }) => ({
            member_id: member.id,
            first_name: member.first_name,
            last_name: member.last_name,
            photo_url: member.photo_url ?? null,
            date,
            age: hideYear ? null : year - birthYear,
          }));
      })
      .sort((a, b) => byDateThenName(a.date, a.first_name, b.date, b.first_name));

    const people = new Map<string, CalendarPerson>(
      members.map((m) => [
        m.id,
        { id: m.id, first_name: m.first_name, last_name: m.last_name, photo_url: m.photo_url ?? null },
      ]),
    );
    const toDay = (value: string) => new Date(value).toISOString().slice(0, 10);
    const events: CalendarEvent[] = eventRows
      .map((event) => ({
        id: event.id,
        title: event.title,
        description: event.description,
        location: event.location,
        start_date: toDay(event.start_date),
        end_date: toDay(event.end_date ?? event.start_date),
        creator: (event.created_by && people.get(event.created_by)) || null,
        can_manage: !!viewer && (viewer.is_admin || event.created_by === viewer.id),
      }))
      .sort((a, b) => byDateThenName(a.start_date, a.title, b.start_date, b.title));

    return { birthdays, events, albums, cousinades };
  },
};

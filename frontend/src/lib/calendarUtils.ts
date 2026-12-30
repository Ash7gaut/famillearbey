import type {
  CalendarAlbum,
  CalendarBirthday,
  CalendarCousinade,
  CalendarData,
  CalendarEvent,
} from '../types/calendar';
import { daysUntil, formatDay } from './cousinadeUtils';

/* Jours « YYYY-MM-DD » et mois « YYYY-MM », calculés en UTC. */

export type CalendarKind = 'cousinade' | 'event' | 'birthday' | 'album';

/** Ordre unique d'affichage, partout. */
export const KIND_ORDER: CalendarKind[] = ['cousinade', 'event', 'birthday', 'album'];

export type CalendarItem = { key: string; start: string; end: string; label: string } & (
  | { kind: 'birthday'; data: CalendarBirthday }
  | { kind: 'event'; data: CalendarEvent }
  | { kind: 'album'; data: CalendarAlbum }
  | { kind: 'cousinade'; data: CalendarCousinade }
);

export interface WeekSegment {
  item: CalendarItem;
  startCol: number;
  endCol: number;
  lane: number;
  continuesBefore: boolean;
  continuesAfter: boolean;
}

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function toUtc(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d || 1));
}

export function addDays(iso: string, delta: number): string {
  const date = toUtc(iso);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export function diffDays(to: string, from: string): number {
  return Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / 86_400_000);
}

export function addMonths(month: string, delta: number): string {
  const date = toUtc(month);
  date.setUTCMonth(date.getUTCMonth() + delta);
  return date.toISOString().slice(0, 7);
}

export function lastDayOfMonth(month: string): string {
  return addDays(`${addMonths(month, 1)}-01`, -1);
}

/** Même quantième dans un autre mois, borné à sa fin. */
export function sameDayIn(iso: string, month: string): string {
  const day = `${month}-${iso.slice(8)}`;
  const last = lastDayOfMonth(month);
  return day > last ? last : day;
}

/** Lundi = 0. */
export function weekdayIndex(iso: string): number {
  return (toUtc(iso).getUTCDay() + 6) % 7;
}

export function isIsoDay(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(toUtc(value).getTime()) && addDays(value, 0) === value;
}

export function monthLabel(month: string): string {
  return capitalize(formatDay(`${month}-01`, { month: 'long', year: 'numeric' }));
}

/** 4 à 6 semaines, lundi d'abord. */
export function buildCalendarGrid(month: string): string[][] {
  const first = `${month}-01`;
  const last = lastDayOfMonth(month);
  const weeks: string[][] = [];
  for (let day = addDays(first, -weekdayIndex(first)); day <= last; day = addDays(day, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, index) => addDays(day, index)));
  }
  return weeks;
}

function compareItems(a: CalendarItem, b: CalendarItem): number {
  return KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.label.localeCompare(b.label, 'fr');
}

export function toItems(data: CalendarData): CalendarItem[] {
  const items: CalendarItem[] = [
    ...data.cousinades.map((c) => ({
      kind: 'cousinade' as const, key: `c-${c.id}`, start: c.start_date, end: c.end_date, label: c.title, data: c,
    })),
    ...data.events.map((e) => ({
      kind: 'event' as const, key: `e-${e.id}`, start: e.start_date, end: e.end_date, label: e.title, data: e,
    })),
    ...data.birthdays.map((b) => ({
      kind: 'birthday' as const, key: `b-${b.member_id}`, start: b.date, end: b.date, label: b.first_name, data: b,
    })),
    ...data.albums.map((a) => ({
      kind: 'album' as const, key: `a-${a.id}`, start: a.date, end: a.date, label: a.title, data: a,
    })),
  ];
  return items.sort(compareItems);
}

export function itemsOn(items: CalendarItem[], iso: string): CalendarItem[] {
  return items.filter((item) => item.start <= iso && iso <= item.end);
}

export function itemsBetween(items: CalendarItem[], from: string, to: string): CalendarItem[] {
  return items.filter((item) => item.start <= to && item.end >= from);
}

/** Répartit les éléments d'une semaine sur des lignes, les plus longs d'abord. */
export function layoutWeek(weekDays: string[], items: CalendarItem[]): WeekSegment[] {
  const first = weekDays[0];
  const last = weekDays[6];
  const segments = itemsBetween(items, first, last).map((item) => ({
    item,
    startCol: item.start < first ? 0 : weekDays.indexOf(item.start),
    endCol: item.end > last ? 6 : weekDays.indexOf(item.end),
    lane: 0,
    continuesBefore: item.start < first,
    continuesAfter: item.end > last,
  }));
  segments.sort(
    (a, b) =>
      b.endCol - b.startCol - (a.endCol - a.startCol) ||
      compareItems(a.item, b.item) ||
      a.item.start.localeCompare(b.item.start),
  );
  const lanes: boolean[][] = [];
  for (const segment of segments) {
    const { startCol, endCol } = segment;
    let lane = 0;
    while (lanes[lane]?.slice(startCol, endCol + 1).some(Boolean)) lane += 1;
    lanes[lane] ??= Array<boolean>(7).fill(false);
    lanes[lane].fill(true, startCol, endCol + 1);
    segment.lane = lane;
  }
  return segments;
}

/** « Aujourd'hui », « Dans 5 jours »… ; rien au-delà de 30 jours. */
export function relativeLabel(iso: string): string | null {
  const days = daysUntil(iso);
  if (Math.abs(days) > 30) return null;
  if (days === 0) return "Aujourd'hui";
  if (days === 1) return 'Demain';
  if (days === -1) return 'Hier';
  return days > 0 ? `Dans ${days} jours` : `Il y a ${-days} jours`;
}

export function birthdayPhrase({ date, age }: CalendarBirthday): string {
  const days = daysUntil(date);
  if (age === null) return days === 0 ? "C'est son anniversaire aujourd'hui" : 'Anniversaire';
  const what = age === 1 ? 'son premier anniversaire' : `ses ${age} ans`;
  if (days > 0) return `Fêtera ${what}`;
  return days === 0 ? `Fête ${what} aujourd'hui` : `A fêté ${what}`;
}

export function albumSubtitle({ years_ago }: CalendarAlbum): string {
  if (years_ago === 0) return 'Album photo';
  return `Souvenir · il y a ${years_ago} an${years_ago > 1 ? 's' : ''}`;
}

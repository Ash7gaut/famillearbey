import type { Attendee, CousinadeBase, CousinadePhase, PersonRef } from '../types/cousinade';

/* ---------- Dates « YYYY-MM-DD » : tout est calculé en UTC pour éviter les décalages ---------- */

function toUtc(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function formatDay(
  iso: string,
  options: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' },
): string {
  return toUtc(iso).toLocaleDateString('fr-FR', { ...options, timeZone: 'UTC' });
}

export function formatDateRange(start: string | null, end: string | null): string {
  if (!start) return 'Date à définir';
  const long: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' };
  if (!end || end === start) return formatDay(start, { weekday: 'long', ...long });
  const sameMonth = start.slice(0, 7) === end.slice(0, 7);
  const from = formatDay(start, sameMonth ? { day: 'numeric' } : { day: 'numeric', month: 'long' });
  return `Du ${from} au ${formatDay(end, long)}`;
}

export function formatTime(time: string): string {
  return time.slice(0, 5).replace(':', ' h ');
}

export function formatPlace(c: Pick<CousinadeBase, 'place_name' | 'place_address'>): string {
  return c.place_name || c.place_address || 'Lieu à définir';
}

/** Jour courant à Paris (même référence que le serveur). */
export function todayIso(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(now);
}

/** Heure courante à Paris « HH:MM ». */
export function nowTime(now = new Date()): string {
  return new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(now);
}

export function daysUntil(iso: string): number {
  return Math.round((toUtc(iso).getTime() - toUtc(todayIso()).getTime()) / 86_400_000);
}

export function countdownLabel(c: Pick<CousinadeBase, 'phase' | 'start_date'>): string | null {
  if (c.phase === 'live') return "C'est maintenant !";
  if (!c.start_date || c.phase === 'past' || c.phase === 'cancelled') return null;
  const days = daysUntil(c.start_date);
  if (days < 0) return null;
  if (days === 0) return "C'est aujourd'hui !";
  return days === 1 ? "C'est demain !" : `Dans ${days} jours`;
}

export const PHASE_LABELS: Record<CousinadePhase, string> = {
  planning: 'En préparation',
  confirmed: 'Confirmée',
  live: 'En cours',
  past: 'Terminée',
  cancelled: 'Annulée',
};

/* ---------- Personnes ---------- */

export function personName(p: Pick<PersonRef, 'first_name' | 'last_name'>): string {
  return `${p.first_name} ${p.last_name}`;
}

export function attendeeName(a: Pick<Attendee, 'member' | 'guest_name'>): string {
  return a.member ? personName(a.member) : a.guest_name ?? 'Invité';
}

/** Moi, ou quelqu'un pour qui j'ai répondu. */
export function isMine(a: Attendee, memberId: string | undefined): boolean {
  return Boolean(memberId) && (a.member?.id === memberId || a.responded_by?.id === memberId);
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count > 1 ? many : one}`;
}

/* ---------- Argent (centimes entiers) ---------- */

export function formatEuros(cents: number): string {
  return (cents / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
}

/** « 12,50 » => 1250. null si la saisie n'est pas un montant entre 0,01 € et 100 000 €. */
export function parseEuros(value: string): number | null {
  const clean = value.replace(/[\s€]/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const cents = Math.round(Number(clean) * 100);
  return cents >= 1 && cents <= 10_000_000 ? cents : null;
}

/* ---------- Liens et partage ---------- */

export function mapsUrl(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

/** Feuille de partage du téléphone ; repli sur WhatsApp. */
export async function shareText(title: string, text: string, url: string): Promise<void> {
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return;
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
    }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`, '_blank', 'noopener');
}

export function cousinadeUrl(id: string): string {
  return `${window.location.origin}/cousinade/${id}`;
}

/* ---------- Agenda (.ics, RFC 5545) ---------- */

function escapeIcs(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');
}

/** Lignes limitées à 75 octets (les suites commencent par une espace). */
function foldIcs(line: string): string {
  const encoder = new TextEncoder();
  let out = '';
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > 75) {
      out += '\r\n ';
      size = 1;
    }
    out += char;
    size += bytes;
  }
  return out;
}

export function buildIcs(c: CousinadeBase & { start_date: string }): string {
  const compact = (date: Date) => date.toISOString().slice(0, 10).replace(/-/g, '');
  const end = toUtc(c.end_date ?? c.start_date);
  end.setUTCDate(end.getUTCDate() + 1); // fin exclusive
  const location = [c.place_name, c.place_address].filter(Boolean).join(', ');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Famille Arbey//Cousinade//FR',
    'BEGIN:VEVENT',
    `UID:cousinade-${c.id}@famillearbey`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')}`,
    `DTSTART;VALUE=DATE:${compact(toUtc(c.start_date))}`,
    `DTEND;VALUE=DATE:${compact(end)}`,
    `SUMMARY:${escapeIcs(c.title)}`,
    ...(location ? [`LOCATION:${escapeIcs(location)}`] : []),
    ...(c.description ? [`DESCRIPTION:${escapeIcs(c.description)}`] : []),
    `URL:${cousinadeUrl(c.id)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.map(foldIcs).join('\r\n')}\r\n`;
}

export function downloadIcs(c: CousinadeBase & { start_date: string }): void {
  const url = URL.createObjectURL(new Blob([buildIcs(c)], { type: 'text/calendar;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'cousinade.ics';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

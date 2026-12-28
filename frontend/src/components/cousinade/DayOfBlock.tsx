import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Navigation, Phone } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { useCousinadeStore } from '../../stores/cousinadeStore';
import { formatPhoneDisplay, phoneHref } from '../profile/memberUtils';
import type { CousinadeDetail, ProgramEntry } from '../../types/cousinade';
import { daysUntil, formatDay, formatTime, isMine, mapsUrl, nowTime, todayIso } from '../../lib/cousinadeUtils';
import { sortProgram } from './ProgrammeSection';
import { BUTTON, ErrorBanner, PRIMARY, useAction } from './ui';

/** Jour J : maintenant / ensuite, arrivées, itinéraire, organisateurs à appeler. */
export function DayOfBlock({ cousinade }: { cousinade: CousinadeDetail }) {
  const selfId = useAuthStore((s) => s.member?.id);
  const write = useCousinadeStore((s) => s.write);
  const { busy, error, run } = useAction();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const day = todayIso(now);
  const time = nowTime(now);
  const program = sortProgram(cousinade.program);
  const started = program.filter((p) => p.day === day && p.start_time.slice(0, 5) <= time);
  const last = started[started.length - 1];
  const current = last && (!last.end_time || last.end_time.slice(0, 5) > time) ? last : undefined;
  const next = program.find((p) => p.day > day || (p.day === day && p.start_time.slice(0, 5) > time));

  const yes = cousinade.attendees.filter((a) => a.status === 'yes');
  const arrived = yes.filter((a) => a.arrived_at).length;
  const mine = yes.filter((a) => isMine(a, selfId));
  const address = cousinade.place_address || cousinade.place_name;

  const moment = (label: string, entry: ProgramEntry | undefined, key: string) =>
    entry && (
      <div className="rounded-xl bg-cream-50 p-3" data-testid={`cousinade-day-${key}`}>
        <p className="text-xs font-semibold uppercase tracking-wide text-warm-700">{label}</p>
        <p className="break-words text-lg font-semibold text-ink-800">{entry.title}</p>
        <p className="text-sm text-ink-500">
          {entry.day !== day && `${daysUntil(entry.day) === 1 ? 'Demain' : formatDay(entry.day)} · `}
          {formatTime(entry.start_time)}
          {entry.place ? ` · ${entry.place}` : ''}
        </p>
      </div>
    );

  return (
    <div className="space-y-3 rounded-2xl border-2 border-arbey-500 bg-arbey-50 p-4" data-testid="cousinade-day-block">
      <h2 className="font-display text-xl font-semibold text-ink-800">C'est le jour J !</h2>
      {moment('Maintenant', current, 'now')}
      {moment('Ensuite', next, 'next')}
      {!current && !next && (
        <p className="text-sm text-ink-600" data-testid="cousinade-day-program-empty">Rien d'autre au programme.</p>
      )}

      <p className="font-semibold text-ink-800" data-testid="cousinade-day-arrived">
        {arrived} / {yes.length} arrivés
      </p>
      <ErrorBanner message={error} data-testid="cousinade-day-error" />
      {mine.map((a) => (
        <button
          key={a.id}
          type="button"
          disabled={busy}
          aria-pressed={Boolean(a.arrived_at)}
          onClick={() => run(() => write('put', `/attendees/${a.id}/arrival`, { arrived: !a.arrived_at }))}
          data-testid={`cousinade-day-arrival-button-${a.id}`}
          className={a.arrived_at ? `${BUTTON} w-full` : `${PRIMARY} w-full`}
        >
          {a.member?.id === selfId
            ? a.arrived_at ? 'Tu es là ✓' : 'Je suis là'
            : a.arrived_at ? `${a.member?.first_name ?? a.guest_name} est là ✓` : `Pointer ${a.member?.first_name ?? a.guest_name}`}
        </button>
      ))}
      {cousinade.can_manage && (
        <Link to={`/cousinade/${cousinade.id}/presents`} className={`${BUTTON} w-full`} data-testid="cousinade-day-checkin-link">
          Pointer les arrivées
        </Link>
      )}
      {address && (
        <a href={mapsUrl(address)} target="_blank" rel="noreferrer" className={`${BUTTON} w-full`} data-testid="cousinade-day-route-link">
          <Navigation className="h-4 w-4" aria-hidden /> Itinéraire
        </a>
      )}
      <div className="space-y-2" data-testid="cousinade-day-phones">
        {cousinade.organizers.filter((o) => o.phone).map((o) => (
          <a key={o.id} href={phoneHref(o.phone!)} className={`${BUTTON} w-full`} data-testid={`cousinade-day-phone-${o.id}`}>
            <Phone className="h-4 w-4 shrink-0" aria-hidden /> <span className="min-w-0 break-words">Appeler {o.first_name} · {formatPhoneDisplay(o.phone!)}</span>
          </a>
        ))}
      </div>
    </div>
  );
}

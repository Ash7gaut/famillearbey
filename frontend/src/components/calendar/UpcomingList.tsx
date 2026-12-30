import { useState } from 'react';
import { KINDS } from './kinds';
import { BUTTON } from '../cousinade/ui';
import { MemberAvatar } from '../profile/MemberAvatar';
import { memberFullName } from '../profile/memberUtils';
import { daysUntil, formatDay } from '../../lib/cousinadeUtils';
import { relativeLabel, type CalendarItem } from '../../lib/calendarUtils';

function subtitle(item: CalendarItem): string {
  const when =
    daysUntil(item.start) < 7
      ? relativeLabel(item.start)!
      : formatDay(item.start, { weekday: 'short', day: 'numeric', month: 'short' });
  if (item.kind !== 'birthday') return when;
  const { age } = item.data;
  return `${age === null ? 'Anniversaire' : `${age} an${age > 1 ? 's' : ''}`} · ${when}`;
}

export function UpcomingList({
  items,
  onSelect,
}: {
  /** null pendant le premier chargement. */
  items: CalendarItem[] | null;
  onSelect: (iso: string) => void;
}) {
  const [limit, setLimit] = useState(5);

  return (
    <section className="min-w-0 space-y-2" data-testid="calendar-upcoming">
      <h2 className="font-display text-lg font-semibold text-ink-800">Prochainement</h2>
      {!items ? (
        <div className="space-y-3" data-testid="calendar-upcoming-loading">
          {[0, 1, 2].map((n) => <div key={n} className="h-16 rounded-2xl bg-cream-300/70 motion-safe:animate-pulse" />)}
        </div>
      ) : items.length === 0 ? (
        <p className="text-sm text-ink-600" data-testid="calendar-upcoming-empty">Rien de prévu pour l'instant.</p>
      ) : (
        <ul className="space-y-1" data-testid="calendar-upcoming-list">
          {items.slice(0, limit).map((item) => (
            <li key={`${item.key}-${item.start}`}>
              <button
                type="button"
                onClick={() => onSelect(item.start)}
                data-testid={`calendar-upcoming-item-${item.key}-${item.start}`}
                className="focus-ring flex min-h-[56px] w-full items-center gap-3 rounded-xl px-2 py-1 text-left hover:bg-cream-100"
              >
                {item.kind === 'birthday' ? (
                  <MemberAvatar member={item.data} size="lg" initialsTone="warm" data-testid={`calendar-upcoming-avatar-${item.data.member_id}`} />
                ) : (
                  <span className={`flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl leading-none ${KINDS[item.kind].pill}`}>
                    <span className="font-display text-lg font-semibold leading-none">{Number(item.start.slice(8))}</span>
                    <span className="text-xs uppercase leading-none">{formatDay(item.start, { month: 'short' }).replace('.', '')}</span>
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 break-words font-medium text-ink-800">
                    {item.kind === 'birthday' ? memberFullName(item.data) : item.label}
                  </span>
                  <span className="block text-sm text-ink-500">{subtitle(item)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {items && items.length > limit && (
        <button type="button" className={`${BUTTON} w-full`} onClick={() => setLimit(limit + 10)} data-testid="calendar-upcoming-more-button">
          Voir plus
        </button>
      )}
    </section>
  );
}

import { FILTER_ORDER, KINDS } from './kinds';
import type { CalendarKind } from '../../lib/calendarUtils';

export type Filters = Record<CalendarKind, boolean>;

export const ALL_FILTERS: Filters = { cousinade: true, event: true, birthday: true, album: true };

/** Les filtres servent aussi de légende. Repliés sur mobile. */
export function CalendarFilters({
  filters,
  open,
  onToggle,
}: {
  filters: Filters;
  open: boolean;
  onToggle: (kind: CalendarKind) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Afficher"
      data-testid="calendar-legend"
      className={`${open ? 'grid grid-cols-4' : 'hidden'} gap-1 px-2 pb-2 md:flex md:flex-wrap md:gap-2 md:px-3`}
    >
      {FILTER_ORDER.map((kind) => {
        const { plural, icon: Icon, pill } = KINDS[kind];
        const active = filters[kind];
        return (
          <button
            key={kind}
            type="button"
            aria-pressed={active}
            onClick={() => onToggle(kind)}
            data-testid={`calendar-filter-${kind}`}
            className={`focus-ring flex min-h-[52px] min-w-0 flex-col items-center justify-center gap-1 rounded-xl border text-xs font-medium md:min-h-[44px] md:flex-row md:gap-2 md:rounded-full md:px-3 md:text-sm ${
              active ? `border-transparent ${pill}` : 'border-cream-400 bg-transparent text-ink-600'
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden />
            <span className={`max-w-full truncate ${active ? '' : 'line-through'}`}>{plural}</span>
          </button>
        );
      })}
    </div>
  );
}

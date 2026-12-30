import { useCallback, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-react';
import { CalendarFilters, type Filters } from './CalendarFilters';
import { MonthPicker } from './MonthPicker';
import { addMonths, monthLabel, type CalendarKind } from '../../lib/calendarUtils';

const ARROW = 'focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-600 hover:bg-cream-200 disabled:opacity-40';

export function CalendarToolbar({
  month,
  currentMonth,
  minMonth,
  maxMonth,
  refreshing,
  filters,
  onMonthChange,
  onToggleFilter,
}: {
  month: string;
  currentMonth: string;
  minMonth: string;
  maxMonth: string;
  refreshing: boolean;
  filters: Filters;
  onMonthChange: (month: string) => void;
  onToggleFilter: (kind: CalendarKind) => void;
}) {
  const [picking, setPicking] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const labelRef = useRef<HTMLButtonElement>(null);
  const closePicker = useCallback(() => setPicking(false), []);
  const filtering = Object.values(filters).includes(false);

  return (
    <div>
      <div className="relative flex items-center gap-1 px-1 py-1 md:px-2 md:py-2">
        <button type="button" className={ARROW} disabled={month <= minMonth} onClick={() => onMonthChange(addMonths(month, -1))} aria-label="Mois précédent" data-testid="calendar-prev-month-button">
          <ChevronLeft className="h-5 w-5" aria-hidden />
        </button>
        <h2 className="flex min-w-0 flex-1 items-center justify-center md:flex-none">
          <button
            ref={labelRef}
            type="button"
            id="calendar-month-label"
            aria-haspopup="dialog"
            aria-expanded={picking}
            onClick={() => setPicking(!picking)}
            data-testid="calendar-month-label"
            className="focus-ring flex min-h-[44px] items-center gap-1 rounded-xl px-2 font-display text-xl font-semibold text-ink-800 hover:bg-cream-100"
          >
            {monthLabel(month)}
            <ChevronDown className="h-4 w-4 shrink-0 text-ink-500" aria-hidden />
          </button>
          {refreshing && (
            <span
              role="status"
              aria-label="Actualisation"
              data-testid="calendar-refreshing-spinner"
              className="h-4 w-4 shrink-0 rounded-full border-2 border-cream-400 border-t-warm-600 motion-safe:animate-spin"
            />
          )}
        </h2>
        <button type="button" className={ARROW} disabled={month >= maxMonth} onClick={() => onMonthChange(addMonths(month, 1))} aria-label="Mois suivant" data-testid="calendar-next-month-button">
          <ChevronRight className="h-5 w-5" aria-hidden />
        </button>
        <button type="button" className={`${ARROW} relative md:hidden`} onClick={() => setFiltersOpen(!filtersOpen)} aria-label="Filtrer" aria-expanded={filtersOpen} data-testid="calendar-filter-button">
          <SlidersHorizontal className="h-5 w-5" aria-hidden />
          {filtering && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-warm-600" data-testid="calendar-filter-badge" />}
        </button>
        {picking && (
          <MonthPicker
            month={month}
            currentMonth={currentMonth}
            minMonth={minMonth}
            maxMonth={maxMonth}
            anchorRef={labelRef}
            onChoose={onMonthChange}
            onClose={closePicker}
          />
        )}
      </div>
      <p className="sr-only" aria-live="polite">{monthLabel(month)}</p>
      <CalendarFilters filters={filters} open={filtersOpen} onToggle={onToggleFilter} />
    </div>
  );
}

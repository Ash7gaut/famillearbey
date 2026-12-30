import { useEffect, useRef, useState } from 'react';
import { CompactMarkers, DetailedMarkers } from './DayMarkers';
import { formatDay } from '../../lib/cousinadeUtils';
import {
  addDays,
  addMonths,
  buildCalendarGrid,
  itemsOn,
  sameDayIn,
  weekdayIndex,
  type CalendarItem,
} from '../../lib/calendarUtils';

const WEEKDAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const ARROW_STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

function dayName(item: CalendarItem): string {
  if (item.kind === 'birthday') return `anniversaire de ${item.label}`;
  return item.kind === 'album' ? `album ${item.label}` : item.label;
}

function dayLabel(iso: string, items: CalendarItem[] | null): string {
  const date = formatDay(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  if (!items) return date;
  const dayItems = itemsOn(items, iso);
  if (dayItems.length === 0) return `${date}, rien de prévu`;
  const count = `${dayItems.length} élément${dayItems.length > 1 ? 's' : ''}`;
  return `${date}, ${count} : ${dayItems.map(dayName).join(', ')}`;
}

export function MonthGrid({
  month,
  items,
  detailed,
  selected,
  today,
  minMonth,
  maxMonth,
  onSelect,
  onMonthChange,
}: {
  month: string;
  /** null tant que le mois affiché n'est pas chargé. */
  items: CalendarItem[] | null;
  detailed: boolean;
  selected: string | null;
  today: string;
  minMonth: string;
  maxMonth: string;
  onSelect: (iso: string) => void;
  onMonthChange: (month: string) => void;
}) {
  const weeks = buildCalendarGrid(month);
  const days = weeks.flat();
  const gridRef = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const pendingFocus = useRef<string | null>(null);
  const shownMonth = useRef(month);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const swipedAt = useRef(0);

  // Un seul arrêt de tabulation dans la grille.
  const tabbable =
    [focused, selected, today].find((iso) => iso && days.includes(iso)) ?? `${month}-01`;

  const focusDay = (iso: string) =>
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-testid="calendar-day-${iso}"]`)?.focus();

  useEffect(() => {
    if (pendingFocus.current) {
      focusDay(pendingFocus.current);
      pendingFocus.current = null;
    }
    const previous = shownMonth.current;
    shownMonth.current = month;
    if (previous === month || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gridRef.current?.animate(
      [
        { opacity: 0.4, transform: `translateX(${month > previous ? 16 : -16}px)` },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 180, easing: 'ease-out' },
    );
  }, [month]);

  function goTo(iso: string) {
    const target = iso.slice(0, 7);
    if (target < minMonth || target > maxMonth) return;
    setFocused(iso);
    if (days.includes(iso)) {
      focusDay(iso);
    } else {
      pendingFocus.current = iso;
      onMonthChange(target);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent, iso: string) {
    if (e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault();
      const target = addMonths(month, e.key === 'PageUp' ? -1 : 1);
      if (target < minMonth || target > maxMonth) return;
      pendingFocus.current = sameDayIn(iso, target);
      setFocused(pendingFocus.current);
      onMonthChange(target);
      return;
    }
    let next: string;
    if (e.key in ARROW_STEPS) next = addDays(iso, ARROW_STEPS[e.key]);
    else if (e.key === 'Home') next = addDays(iso, -weekdayIndex(iso));
    else if (e.key === 'End') next = addDays(iso, 6 - weekdayIndex(iso));
    else return;
    e.preventDefault();
    goTo(next);
  }

  // Balayage tactile : gauche = mois suivant. Ignoré près du bord (retour iOS), à deux doigts ou zoomé.
  function handleTouchStart(e: React.TouchEvent) {
    const { clientX: x, clientY: y } = e.touches[0];
    const ignored =
      e.touches.length > 1 ||
      x < 24 ||
      x > window.innerWidth - 24 ||
      (window.visualViewport?.scale ?? 1) > 1.01;
    touch.current = ignored ? null : { x, y };
  }

  function handleTouchEnd(e: React.TouchEvent) {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) < 50 || Math.abs(dx) <= 1.5 * Math.abs(dy)) return;
    const target = addMonths(month, dx < 0 ? 1 : -1);
    if (target < minMonth || target > maxMonth) return;
    swipedAt.current = Date.now();
    onMonthChange(target);
  }

  const Markers = detailed ? DetailedMarkers : CompactMarkers;

  return (
    <div
      ref={gridRef}
      role="grid"
      aria-labelledby="calendar-month-label"
      aria-busy={!items}
      data-testid="calendar-grid"
      className="touch-pan-y touch-pinch-zoom"
      onTouchStart={handleTouchStart}
      onTouchMove={(e) => {
        if (e.touches.length > 1) touch.current = null;
      }}
      onTouchEnd={handleTouchEnd}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget) && !pendingFocus.current) setFocused(null);
      }}
    >
      <div role="row" className="grid h-6 grid-cols-7 text-center text-xs font-semibold text-ink-500">
        {WEEKDAYS.map((name) => (
          <div key={name} role="columnheader" aria-label={name} className="self-center">
            <abbr title={name} className="capitalize no-underline" aria-hidden>
              {name.slice(0, detailed ? 3 : 1)}
            </abbr>
          </div>
        ))}
      </div>
      {weeks.map((week, weekIndex) => (
        <div key={week[0]} role="row" className="relative grid grid-cols-7 border-t border-cream-300/50">
          {week.map((iso, col) => {
            const inMonth = iso.startsWith(month);
            const isSelected = iso === selected;
            const isToday = iso === today;
            const rounded =
              weekIndex === weeks.length - 1 ? (col === 0 ? 'sm:rounded-bl-2xl' : col === 6 ? 'sm:rounded-br-2xl' : '') : '';
            return (
              <div key={iso} role="gridcell" aria-selected={isSelected} className="min-w-0">
                <button
                  type="button"
                  tabIndex={iso === tabbable ? 0 : -1}
                  aria-label={dayLabel(iso, items)}
                  aria-current={isToday ? 'date' : undefined}
                  onClick={() => {
                    if (Date.now() - swipedAt.current < 400) return;
                    if (!inMonth) pendingFocus.current = iso;
                    setFocused(iso);
                    onSelect(iso);
                  }}
                  onFocus={() => setFocused(iso)}
                  onKeyDown={(e) => handleKeyDown(e, iso)}
                  data-testid={`calendar-day-${iso}`}
                  className={`focus-ring flex w-full flex-col focus-visible:z-10 focus-visible:ring-inset focus-visible:ring-offset-0 ${
                    detailed ? 'h-[116px] items-start p-1' : 'h-[52px] items-center pt-0.5'
                  } ${rounded} ${
                    isSelected
                      ? 'bg-warm-50 ring-2 ring-inset ring-warm-500'
                      : `${col >= 5 ? 'bg-cream-100/60' : ''} hover:bg-cream-100`
                  }`}
                >
                  <span
                    className={`flex items-center justify-center rounded-full text-sm ${detailed ? 'h-7 w-7' : 'h-6 w-6'} ${
                      isToday
                        ? 'bg-warm-700 font-semibold text-cream-50'
                        : inMonth
                          ? 'font-semibold text-ink-700'
                          : 'font-normal text-ink-500'
                    }`}
                  >
                    {Number(iso.slice(8))}
                  </span>
                </button>
              </div>
            );
          })}
          {items && (
            <div className="pointer-events-none absolute inset-0" aria-hidden>
              <Markers week={week} month={month} items={items} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

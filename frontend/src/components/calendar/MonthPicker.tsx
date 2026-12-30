import { useEffect, useRef, useState, type RefObject } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatDay } from '../../lib/cousinadeUtils';

const ARROW = 'focus-ring flex h-11 w-11 items-center justify-center rounded-xl text-ink-600 hover:bg-cream-200 disabled:opacity-40';

export function MonthPicker({
  month,
  currentMonth,
  minMonth,
  maxMonth,
  anchorRef,
  onChoose,
  onClose,
}: {
  month: string;
  currentMonth: string;
  minMonth: string;
  maxMonth: string;
  anchorRef: RefObject<HTMLButtonElement>;
  onChoose: (month: string) => void;
  onClose: () => void;
}) {
  const [year, setYear] = useState(Number(month.slice(0, 4)));
  const rootRef = useRef<HTMLDivElement>(null);
  const shownRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    shownRef.current?.focus();
  }, []);

  useEffect(() => {
    function close() {
      onClose();
      anchorRef.current?.focus();
    }
    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !anchorRef.current?.contains(target)) close();
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') close();
    }

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [anchorRef, onClose]);

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-label="Choisir un mois"
      data-testid="calendar-month-picker"
      className="absolute left-1/2 top-full z-20 w-72 -translate-x-1/2 rounded-2xl border border-cream-300 bg-cream-50 p-3 shadow-xl md:left-3 md:translate-x-0"
    >
      <div className="flex items-center justify-between">
        <button type="button" className={ARROW} disabled={year <= Number(minMonth.slice(0, 4))} onClick={() => setYear(year - 1)} aria-label="Année précédente" data-testid="calendar-picker-prev-year-button">
          <ChevronLeft className="h-5 w-5" aria-hidden />
        </button>
        <span className="font-display text-lg font-semibold text-ink-800" data-testid="calendar-picker-year">{year}</span>
        <button type="button" className={ARROW} disabled={year >= Number(maxMonth.slice(0, 4))} onClick={() => setYear(year + 1)} aria-label="Année suivante" data-testid="calendar-picker-next-year-button">
          <ChevronRight className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-1">
        {Array.from({ length: 12 }, (_, index) => {
          const value = `${year}-${String(index + 1).padStart(2, '0')}`;
          const shown = value === month;
          return (
            <button
              key={value}
              ref={shown ? shownRef : undefined}
              type="button"
              disabled={value < minMonth || value > maxMonth}
              aria-current={shown ? 'true' : undefined}
              aria-label={formatDay(`${value}-01`, { month: 'long', year: 'numeric' })}
              onClick={() => {
                onChoose(value);
                onClose();
                anchorRef.current?.focus();
              }}
              data-testid={`calendar-picker-month-${value}`}
              className={`focus-ring min-h-[44px] rounded-xl text-sm font-medium disabled:opacity-40 ${
                shown ? 'bg-warm-100 text-warm-800' : 'text-ink-700 hover:bg-cream-200'
              } ${value === currentMonth ? 'ring-1 ring-warm-300' : ''}`}
            >
              {formatDay(`${value}-01`, { month: 'short' })}
            </button>
          );
        })}
      </div>
    </div>
  );
}

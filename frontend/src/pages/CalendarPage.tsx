import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { AgendaPanel } from '../components/calendar/AgendaPanel';
import { ALL_FILTERS, type Filters } from '../components/calendar/CalendarFilters';
import { CalendarToolbar } from '../components/calendar/CalendarToolbar';
import { EventFormModal } from '../components/calendar/EventFormModal';
import { MonthGrid } from '../components/calendar/MonthGrid';
import { UpcomingList } from '../components/calendar/UpcomingList';
import { useCalendarData } from '../components/calendar/useCalendarData';
import { BUTTON, PRIMARY } from '../components/cousinade/ui';
import { ErrorMessage } from '../components/ui/ErrorMessage';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { todayIso } from '../lib/cousinadeUtils';
import { addMonths, buildCalendarGrid, isIsoDay, toItems, type CalendarItem } from '../lib/calendarUtils';
import type { CalendarEvent } from '../types/calendar';

const DETAILED_QUERY = '(min-width: 768px) and (max-width: 1023.98px), (min-width: 1280px)';
const DESKTOP_QUERY = '(min-width: 1024px)';

const scrollBehavior = (): ScrollBehavior =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';

export function CalendarPage() {
  const today = todayIso();
  const currentMonth = today.slice(0, 7);
  const minMonth = `${Number(today.slice(0, 4)) - 10}-01`;
  const maxMonth = `${Number(today.slice(0, 4)) + 5}-12`;

  // Mois et jour sélectionné sont dérivés de ?date= (jour, ou mois seul).
  const [params, setParams] = useSearchParams();
  const raw = params.get('date') ?? '';
  const valid =
    isIsoDay(raw.length === 7 ? `${raw}-01` : raw) && raw.slice(0, 7) >= minMonth && raw.slice(0, 7) <= maxMonth;
  const month = valid ? raw.slice(0, 7) : currentMonth;
  const selected = !valid ? today : raw.length === 10 ? raw : null;
  const setDate = (date: string) => setParams({ date }, { replace: true });
  const goToMonth = (next: string) => setDate(next === currentMonth ? today : next);

  const { data, status, covers, ensure, reload } = useCalendarData(month, currentMonth);
  const weeks = buildCalendarGrid(month);
  const gridFrom = weeks[0][0];
  const gridTo = weeks[weeks.length - 1][6];
  useEffect(() => ensure(gridFrom, gridTo), [ensure, gridFrom, gridTo]);

  const detailed = useMediaQuery(DETAILED_QUERY);
  const [filters, setFilters] = useState<Filters>(ALL_FILTERS);
  const visible = (item: CalendarItem) => filters[item.kind];
  const items = useMemo(() => (data ? toItems(data) : []), [data]);
  const covered = covers(gridFrom, gridTo);
  const failed = status === 'error';

  const upcomingEnd = `${addMonths(currentMonth, 12)}${today.slice(7)}`;
  const upcoming = items
    .filter((item) => item.kind !== 'album' && item.start > today && item.start <= upcomingEnd && visible(item))
    .sort((a, b) => a.start.localeCompare(b.start));

  const [form, setForm] = useState<{ date: string; event?: CalendarEvent } | null>(null);
  const [announce, setAnnounce] = useState('');
  const opener = useRef<HTMLElement | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const asideRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  function openForm(date: string, event?: CalendarEvent) {
    opener.current = document.activeElement as HTMLElement | null;
    setAnnounce('');
    setForm({ date, event });
  }

  function closeForm() {
    setForm(null);
    requestAnimationFrame(() => opener.current?.isConnected && opener.current.focus());
  }

  function handleSaved(startDate: string) {
    setAnnounce(form?.event ? 'Événement modifié' : 'Événement ajouté');
    setFilters((f) => ({ ...f, event: true }));
    setDate(startDate);
    void reload();
  }

  async function handleDeleted() {
    await reload();
    setAnnounce('Événement supprimé');
    titleRef.current?.focus({ preventScroll: true });
  }

  /** Sous 1024px, remonte le panneau s'il est trop près de la barre de navigation. */
  function selectDay(iso: string) {
    setDate(iso);
    requestAnimationFrame(() => {
      const nav = document.querySelector('[data-testid="nav-mobile"]');
      const title = titleRef.current;
      if (!nav || !title || window.matchMedia(DESKTOP_QUERY).matches) return;
      const missing = title.getBoundingClientRect().top - (nav.getBoundingClientRect().top - 140);
      if (missing > 0) window.scrollBy({ top: missing, behavior: scrollBehavior() });
    });
  }

  function selectUpcoming(iso: string) {
    setDate(iso);
    requestAnimationFrame(() => {
      if (window.matchMedia(DESKTOP_QUERY).matches) asideRef.current?.scrollTo({ top: 0 });
      else cardRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
      titleRef.current?.focus({ preventScroll: true });
    });
  }

  const defaultDate = selected ?? (month === currentMonth ? today : `${month}-01`);

  return (
    <div className="space-y-4 sm:space-y-6" data-testid="calendar-page">
      <div className="flex items-center justify-between gap-3 sm:items-start">
        <div className="min-w-0">
          <h1 className="page-title" data-testid="calendar-title">
            Calendrier<span className="hidden sm:inline"> familial</span>
          </h1>
          <p className="page-subtitle hidden sm:block">Anniversaires, retrouvailles et souvenirs de la famille.</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button type="button" className={BUTTON} onClick={() => setDate(today)} data-testid="calendar-today-button">
            Aujourd'hui
          </button>
          <button
            type="button"
            className={`${PRIMARY} min-w-[44px]`}
            onClick={() => openForm(defaultDate)}
            aria-label="Ajouter un événement"
            data-testid="calendar-new-event-button"
          >
            <Plus className="h-4 w-4" aria-hidden />
            <span className="hidden sm:inline">Ajouter</span>
          </button>
        </div>
      </div>

      {failed && covered && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200" data-testid="calendar-refresh-error">
          Impossible d'actualiser le calendrier.
          <button type="button" className={BUTTON} onClick={() => void reload()} data-testid="calendar-refresh-retry-button">
            Réessayer
          </button>
        </div>
      )}

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_280px] lg:items-start lg:gap-5 xl:grid-cols-[minmax(0,1fr)_300px] xl:gap-6">
        <div ref={cardRef} className="card relative z-10 -mx-4 scroll-mt-20 rounded-none border-x-0 !p-0 sm:mx-0 sm:rounded-2xl sm:border-x">
          <CalendarToolbar
            month={month}
            currentMonth={currentMonth}
            minMonth={minMonth}
            maxMonth={maxMonth}
            refreshing={status === 'loading' && !!data}
            filters={filters}
            onMonthChange={goToMonth}
            onToggleFilter={(kind) => setFilters((f) => ({ ...f, [kind]: !f[kind] }))}
          />
          <MonthGrid
            month={month}
            items={covered ? items.filter(visible) : null}
            detailed={detailed}
            selected={selected}
            today={today}
            minMonth={minMonth}
            maxMonth={maxMonth}
            onSelect={selectDay}
            onMonthChange={goToMonth}
          />
        </div>

        <aside
          ref={asideRef}
          className="mt-4 space-y-6 md:grid md:grid-cols-2 md:gap-6 md:space-y-0 lg:sticky lg:top-10 lg:mt-0 lg:block lg:max-h-[calc(100dvh-5rem)] lg:space-y-6 lg:overflow-y-auto lg:p-1"
          data-testid="calendar-aside"
        >
          {failed && !covered ? (
            <div data-testid="calendar-error">
              <ErrorMessage message="Le calendrier n'a pas pu être chargé. Vérifiez votre connexion." onRetry={() => void reload()} />
            </div>
          ) : (
            <>
              <AgendaPanel
                month={month}
                selected={selected}
                items={covered ? items : null}
                visible={visible}
                allHidden={!Object.values(filters).includes(true)}
                titleRef={titleRef}
                onNewEvent={openForm}
                onResetFilters={() => setFilters(ALL_FILTERS)}
                onEdit={(event) => openForm(event.start_date, event)}
                onDeleted={handleDeleted}
              />
              <UpcomingList items={data ? upcoming : null} onSelect={selectUpcoming} />
            </>
          )}
        </aside>
      </div>

      <p className="sr-only" role="status" data-testid="calendar-status">{announce}</p>

      {form && <EventFormModal date={form.date} event={form.event} onSaved={handleSaved} onClose={closeForm} />}
    </div>
  );
}

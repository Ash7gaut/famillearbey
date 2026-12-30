import { Fragment, type ReactNode, type RefObject } from 'react';
import { Plus } from 'lucide-react';
import { AgendaCard, type EventCardActions } from './AgendaCard';
import { BUTTON } from '../cousinade/ui';
import { formatDay, todayIso } from '../../lib/cousinadeUtils';
import {
  capitalize,
  itemsBetween,
  itemsOn,
  lastDayOfMonth,
  relativeLabel,
  type CalendarItem,
} from '../../lib/calendarUtils';

/** L'année n'est affichée que si elle diffère de l'année courante. */
const yearOption = (iso: string) => (iso.slice(0, 4) === todayIso().slice(0, 4) ? undefined : 'numeric');

function dayTitle(iso: string): string {
  return capitalize(formatDay(iso, { weekday: 'long', day: 'numeric', month: 'long', year: yearOption(iso) }));
}

export function AgendaPanel({
  month,
  selected,
  items,
  visible,
  allHidden,
  titleRef,
  onNewEvent,
  onResetFilters,
  ...actions
}: {
  month: string;
  selected: string | null;
  /** null tant que le mois affiché n'est pas chargé. */
  items: CalendarItem[] | null;
  visible: (item: CalendarItem) => boolean;
  allHidden: boolean;
  titleRef: RefObject<HTMLHeadingElement>;
  onNewEvent: (iso: string) => void;
  onResetFilters: () => void;
} & EventCardActions) {
  const first = `${month}-01`;
  const scoped = !items ? [] : selected ? itemsOn(items, selected) : itemsBetween(items, first, lastDayOfMonth(month));
  const shown = scoped.filter(visible);
  const relative = selected && relativeLabel(selected);
  const card = (item: CalendarItem) => <AgendaCard key={`${item.key}-${item.start}`} item={item} {...actions} />;

  let content: ReactNode;
  if (!items) {
    content = (
      <div role="status" aria-label="Chargement du calendrier" className="space-y-3" data-testid="calendar-loading-spinner">
        {[0, 1].map((n) => <div key={n} className="h-16 rounded-2xl bg-cream-300/70 motion-safe:animate-pulse" />)}
      </div>
    );
  } else if (allHidden || (shown.length === 0 && scoped.length > 0)) {
    content = (
      <div className="space-y-3 text-sm text-ink-600" data-testid="calendar-filtered-empty">
        <p>{allHidden ? 'Tout est masqué.' : 'Rien à afficher avec ces filtres.'}</p>
        <button type="button" className={BUTTON} onClick={onResetFilters} data-testid="calendar-reset-filters-button">
          Tout réafficher
        </button>
      </div>
    );
  } else if (shown.length === 0) {
    content = selected ? (
      <p className="text-sm text-ink-600" data-testid="calendar-day-empty">
        Rien de prévu ce jour-là.{selected >= todayIso() && ' Et si on se voyait ?'}
      </p>
    ) : (
      <p className="text-sm text-ink-600" data-testid="calendar-month-empty">Rien de prévu ce mois-ci.</p>
    );
  } else if (selected) {
    content = <div className="space-y-3" data-testid="calendar-day-list">{shown.map(card)}</div>;
  } else {
    // Vue du mois : regroupée par date ; un élément commencé avant est rangé au 1er.
    const dateOf = (item: CalendarItem) => (item.start > first ? item.start : first);
    const sorted = [...shown].sort((a, b) => dateOf(a).localeCompare(dateOf(b)));
    content = (
      <div className="space-y-3" data-testid="calendar-month-list">
        {sorted.map((item, index) => (
          <Fragment key={`${item.key}-${item.start}`}>
            {(index === 0 || dateOf(sorted[index - 1]) !== dateOf(item)) && (
              <h3 className="text-sm font-semibold text-ink-600">
                {capitalize(formatDay(dateOf(item), { weekday: 'short', day: 'numeric', month: 'long' }))}
              </h3>
            )}
            {card(item)}
          </Fragment>
        ))}
      </div>
    );
  }

  return (
    <section className="min-w-0 space-y-3" data-testid="calendar-day-panel">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 ref={titleRef} tabIndex={-1} aria-live="polite" className="focus-ring rounded-lg font-display text-lg font-semibold text-ink-800" data-testid="calendar-day-panel-title">
            {selected ? dayTitle(selected) : `En ${formatDay(first, { month: 'long', year: yearOption(first) })}`}
          </h2>
          {relative && <p className="text-sm text-ink-500">{relative}</p>}
        </div>
        {selected && (
          <button
            type="button"
            className={`${BUTTON} shrink-0`}
            onClick={() => onNewEvent(selected)}
            aria-label={`Ajouter un événement le ${formatDay(selected)}`}
            data-testid="calendar-day-new-event-button"
          >
            <Plus className="h-4 w-4" aria-hidden />
            Ajouter
          </button>
        )}
      </div>
      {content}
    </section>
  );
}

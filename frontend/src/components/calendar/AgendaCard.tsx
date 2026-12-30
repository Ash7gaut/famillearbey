import { Link } from 'react-router-dom';
import { ChevronRight, MapPin } from 'lucide-react';
import { KINDS } from './kinds';
import { AlbumCreatorLine } from '../albums/AlbumCreatorLine';
import { ErrorBanner, RowActions, useAction } from '../cousinade/ui';
import { MemberAvatar } from '../profile/MemberAvatar';
import { memberFullName } from '../profile/memberUtils';
import { api } from '../../services/api';
import { formatDateRange, formatPlace } from '../../lib/cousinadeUtils';
import { albumSubtitle, birthdayPhrase, type CalendarItem } from '../../lib/calendarUtils';
import type { CalendarEvent } from '../../types/calendar';

export interface EventCardActions {
  onEdit: (event: CalendarEvent) => void;
  /** Recharge le calendrier après la suppression. */
  onDeleted: () => Promise<void>;
}

const CARD = 'flex gap-3 rounded-2xl border p-3';
const LINK_CARD = `focus-ring ${CARD} items-center transition hover:shadow-warm`;
const chevron = <ChevronRight className="h-5 w-5 shrink-0 text-ink-500" aria-hidden />;

function EventCard({ event, onEdit, onDeleted }: { event: CalendarEvent } & EventCardActions) {
  const { busy, error, run } = useAction();
  const { icon: Icon, card } = KINDS.event;

  return (
    <div className={`${CARD} items-start ${card}`} data-testid={`event-${event.id}`}>
      <Icon className="mt-0.5 h-5 w-5 shrink-0 text-arbey-800" aria-hidden />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="break-words font-medium text-ink-800" data-testid={`event-title-${event.id}`}>{event.title}</p>
        {event.end_date !== event.start_date && (
          <p className="text-sm text-ink-600">{formatDateRange(event.start_date, event.end_date)}</p>
        )}
        {event.location && (
          <p className="flex items-start gap-1 text-sm text-ink-600">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span className="min-w-0 break-words">{event.location}</span>
          </p>
        )}
        {event.description && (
          <p className="whitespace-pre-line break-words text-sm text-ink-600">{event.description}</p>
        )}
        <AlbumCreatorLine creator={event.creator} className="!text-ink-500" />
        <ErrorBanner message={error} data-testid={`event-delete-error-${event.id}`} />
        {event.can_manage && (
          <div className="flex justify-end">
            <RowActions
              testId="event"
              id={event.id}
              disabled={busy}
              onEdit={() => onEdit(event)}
              onDelete={() =>
                void run(async () => {
                  await api.delete(`/events/${event.id}`);
                  await onDeleted();
                })
              }
            />
          </div>
        )}
      </div>
    </div>
  );
}

export function AgendaCard({ item, ...actions }: { item: CalendarItem } & EventCardActions) {
  const { icon: Icon, card } = KINDS[item.kind];

  if (item.kind === 'event') return <EventCard event={item.data} {...actions} />;

  if (item.kind === 'birthday') {
    const person = item.data;
    return (
      <Link to={`/profil/${person.member_id}`} className={`${LINK_CARD} ${card}`} data-testid={`calendar-birthday-${person.member_id}`}>
        <MemberAvatar member={person} size="xl" initialsTone="warm" data-testid={`calendar-birthday-avatar-${person.member_id}`} />
        <span className="min-w-0 flex-1">
          <span className="block break-words font-medium text-ink-800">{memberFullName(person)}</span>
          <span className="block text-sm text-ink-600">{birthdayPhrase(person)}</span>
        </span>
        {chevron}
      </Link>
    );
  }

  if (item.kind === 'album') {
    const album = item.data;
    return (
      <Link to={`/albums/${album.id}`} className={`${LINK_CARD} ${card}`} data-testid={`calendar-album-${album.id}`}>
        {album.cover_url ? (
          <img src={album.cover_url} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
        ) : (
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-cream-200">
            <Icon className="h-5 w-5 text-ink-500" aria-hidden />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block break-words font-medium text-ink-800">{album.title}</span>
          <span className="block text-sm text-ink-600">{albumSubtitle(album)}</span>
        </span>
        {chevron}
      </Link>
    );
  }

  const cousinade = item.data;
  return (
    <Link to={`/cousinade/${cousinade.id}`} className={`${LINK_CARD} ${card}`} data-testid={`calendar-cousinade-${cousinade.id}`}>
      <Icon className="h-5 w-5 shrink-0 text-arbey-800" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block break-words font-medium text-ink-800">{cousinade.title}</span>
        <span className="block text-sm text-ink-600">{formatDateRange(cousinade.start_date, cousinade.end_date)}</span>
        <span className="block break-words text-sm text-ink-600">{formatPlace({ place_name: cousinade.place_name, place_address: null })}</span>
        <span className="block text-sm text-ink-500">{cousinade.status === 'confirmed' ? 'Confirmée' : 'En préparation'}</span>
      </span>
      {chevron}
    </Link>
  );
}

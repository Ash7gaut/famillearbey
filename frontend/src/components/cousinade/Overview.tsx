import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { BedDouble, CalendarPlus, Car, ChevronRight, ClipboardList, ListChecks, Megaphone, MessageCircle, Navigation, Share2, ShoppingBasket, Users, Vote, Wallet } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { useGroupsStore } from '../../stores/groupsStore';
import type { CousinadeDetail } from '../../types/cousinade';
import { countdownLabel, cousinadeUrl, downloadIcs, formatDateRange, formatEuros, formatPlace, formatTime, mapsUrl, personName, plural, shareText } from '../../lib/cousinadeUtils';
import { AlbumBlock } from './AlbumBlock';
import { announcementMeta, sortAnnouncements } from './AnnoncesSection';
import { myBalanceLines } from './BudgetSection';
import { DayOfBlock } from './DayOfBlock';
import { ManageBlock } from './ManageBlock';
import { MyAnswerCard } from './MyAnswerCard';
import { BUTTON, PhaseBadge } from './ui';

export const SECTIONS = ['sondage', 'presents', 'apporter', 'programme', 'trajets', 'couchages', 'taches', 'budget', 'annonces'] as const;
export type Section = (typeof SECTIONS)[number];

/** Icône au-dessus du libellé : les trois actions tiennent sur une ligne. */
const HEADER_ACTION = `${BUTTON} flex-col !gap-1 !px-1`;

function Header({ cousinade }: { cousinade: CousinadeDetail }) {
  const address = cousinade.place_address || cousinade.place_name;
  const countdown = countdownLabel(cousinade);
  const { start_date } = cousinade;
  return (
    <header className="card space-y-3 !p-4" data-testid="cousinade-header">
      <div className="flex flex-wrap items-center gap-2">
        <PhaseBadge phase={cousinade.phase} data-testid="cousinade-phase-badge" />
        {countdown && <span className="text-sm font-semibold text-warm-700" data-testid="cousinade-countdown">{countdown}</span>}
      </div>
      <h1 className="page-title break-words" data-testid="cousinade-title">{cousinade.title}</h1>
      <div className="text-ink-700">
        <p className="font-semibold first-letter:uppercase" data-testid="cousinade-dates">
          {formatDateRange(cousinade.start_date, cousinade.end_date)}
          {cousinade.start_time ? ` · ${formatTime(cousinade.start_time)}` : ''}
        </p>
        <p className="break-words" data-testid="cousinade-place">
          {formatPlace(cousinade)}
          {cousinade.place_name && cousinade.place_address && <span className="block text-sm text-ink-500">{cousinade.place_address}</span>}
        </p>
      </div>
      {cousinade.description && <p className="whitespace-pre-line break-words text-sm text-ink-600" data-testid="cousinade-description">{cousinade.description}</p>}
      {cousinade.organizers.length > 0 && (
        <p className="text-sm text-ink-500" data-testid="cousinade-organizers">
          Organisé par {cousinade.organizers.map(personName).join(', ')}
        </p>
      )}
      <div className="grid auto-cols-fr grid-flow-col gap-2">
        {address && (
          <a href={mapsUrl(address)} target="_blank" rel="noreferrer" className={HEADER_ACTION} data-testid="cousinade-route-link">
            <Navigation className="h-4 w-4 shrink-0" aria-hidden /> Itinéraire
          </a>
        )}
        {start_date && cousinade.phase !== 'cancelled' && (
          <button type="button" className={HEADER_ACTION} onClick={() => downloadIcs({ ...cousinade, start_date })} data-testid="cousinade-ics-button">
            <CalendarPlus className="h-4 w-4 shrink-0" aria-hidden /> Agenda
          </button>
        )}
        <button
          type="button"
          className={HEADER_ACTION}
          data-testid="cousinade-share-button"
          onClick={() => void shareText(cousinade.title, `${cousinade.title} · ${formatDateRange(cousinade.start_date, cousinade.end_date)} · ${formatPlace(cousinade)}`, cousinadeUrl(cousinade.id))}
        >
          <Share2 className="h-4 w-4 shrink-0" aria-hidden /> Partager
        </button>
      </div>
    </header>
  );
}

export function Overview({ cousinade }: { cousinade: CousinadeDetail }) {
  const selfId = useAuthStore((s) => s.member?.id);
  const groups = useGroupsStore((s) => s.groups);
  const fetchGroups = useGroupsStore((s) => s.fetchGroups);
  const base = `/cousinade/${cousinade.id}`;
  const cancelled = cousinade.phase === 'cancelled';
  const past = cousinade.phase === 'past';
  const live = cousinade.phase === 'live';

  useEffect(() => {
    if (cousinade.whatsapp_group_id) void fetchGroups();
  }, [cousinade.whatsapp_group_id, fetchGroups]);

  const group = groups.find((g) => g.id === cousinade.whatsapp_group_id);
  const answered = cousinade.attendees.some((a) => a.member?.id === selfId);
  const toVote = cousinade.status === 'planning' ? cousinade.poll_options.filter((o) => !o.my_vote).length : 0;
  const myTasks = cousinade.tasks.filter((t) => !t.done && t.assignee?.id === selfId);
  const myItems = cousinade.items.filter((i) => i.my_quantity > 0);
  const announcement = sortAnnouncements(cousinade.announcements)[0];
  const balance = myBalanceLines(cousinade, selfId);
  const yes = cousinade.attendees.filter((a) => a.status === 'yes').length;
  const missingItems = cousinade.items.filter((i) => i.claimed < i.quantity).length;
  const openTasks = cousinade.tasks.filter((t) => !t.done).length;

  const todos = [
    !answered && !past && { key: 'answer', to: `${base}/presents`, text: 'Dire si tu viens' },
    toVote > 0 && !past && { key: 'vote', to: `${base}/sondage`, text: `Voter (${plural(toVote, 'proposition')})` },
    ...myTasks.map((t) => ({ key: `task-${t.id}`, to: `${base}/taches`, text: `Ta tâche : ${t.title}` })),
    ...(past ? [] : myItems.map((i) => ({ key: `item-${i.id}`, to: `${base}/apporter`, text: `Tu apportes : ${i.label}` }))),
    ...balance.map((line, i) => ({ key: `balance-${i}`, to: `${base}/budget`, text: line })),
  ].filter((t): t is { key: string; to: string; text: string } => Boolean(t));

  const tiles: { section: Section; label: string; icon: LucideIcon; summary: string }[] = [
    { section: 'sondage', label: 'Sondage', icon: Vote, summary: cousinade.poll_options.length ? plural(cousinade.poll_options.length, 'proposition') : 'Aucune proposition' },
    { section: 'presents', label: 'Qui vient', icon: Users, summary: plural(yes, 'présent') },
    { section: 'apporter', label: 'À apporter', icon: ShoppingBasket, summary: cousinade.items.length ? (missingItems ? `${missingItems} à prendre` : 'Tout est pris') : 'Liste vide' },
    { section: 'programme', label: 'Programme', icon: ClipboardList, summary: cousinade.program.length ? plural(cousinade.program.length, 'moment') : 'À préparer' },
    { section: 'trajets', label: 'Trajets', icon: Car, summary: cousinade.rides.length ? plural(cousinade.rides.length, 'trajet') : 'Aucun trajet' },
    { section: 'couchages', label: 'Couchages', icon: BedDouble, summary: cousinade.lodgings.length ? plural(cousinade.lodgings.length, 'couchage') : 'Aucun' },
    { section: 'taches', label: 'Tâches', icon: ListChecks, summary: cousinade.tasks.length ? `${openTasks} à faire` : 'Aucune' },
    { section: 'budget', label: 'Budget', icon: Wallet, summary: formatEuros(cousinade.budget.total_cents) },
    { section: 'annonces', label: 'Annonces', icon: Megaphone, summary: plural(cousinade.announcements.length, 'annonce') },
  ];

  return (
    <div className="space-y-4" data-testid="cousinade-overview">
      {live && <DayOfBlock cousinade={cousinade} />}
      <Header cousinade={cousinade} />

      {cancelled && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200" role="alert" data-testid="cousinade-cancelled-banner">
          <p className="font-semibold">Cette cousinade est annulée.</p>
          {cousinade.cancel_reason && <p className="break-words text-sm">{cousinade.cancel_reason}</p>}
        </div>
      )}

      {past && (
        <>
          <AlbumBlock cousinade={cousinade} />
          <Link to={`${base}/budget`} className="card focus-ring flex items-center justify-between gap-3 !p-4 no-underline" data-testid="cousinade-past-budget-link">
            <span>
              <span className="block font-display text-lg font-semibold text-ink-800">Les comptes</span>
              <span className="block text-sm text-ink-600">{balance.length ? balance.join(' · ') : `Total : ${formatEuros(cousinade.budget.total_cents)}`}</span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-ink-400" aria-hidden />
          </Link>
        </>
      )}

      {!cancelled && !past && <MyAnswerCard cousinade={cousinade} />}

      {!cancelled && todos.length > 0 && (
        <div className="card !p-4" data-testid="cousinade-todo-block">
          <h2 className="mb-1 font-display text-lg font-semibold text-ink-800">À faire pour toi</h2>
          <ul className="divide-y divide-cream-300/60" data-testid="cousinade-todo-list">
            {todos.map((todo) => (
              <li key={todo.key}>
                <Link to={todo.to} className="focus-ring flex min-h-[48px] items-center justify-between gap-2 py-2 text-ink-800 no-underline" data-testid={`cousinade-todo-${todo.key}`}>
                  <span className="min-w-0 break-words">{todo.text}</span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-ink-400" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {announcement && (
        <Link to={`${base}/annonces`} className="focus-ring block rounded-2xl border border-warm-200 bg-warm-50 p-4 no-underline" data-testid="cousinade-last-announcement">
          <p className="flex items-center gap-2 text-sm font-semibold text-warm-800">
            <Megaphone className="h-4 w-4" aria-hidden /> Dernière annonce
          </p>
          <p className="mt-1 line-clamp-4 whitespace-pre-line break-words text-ink-800">{announcement.body}</p>
          <p className="mt-1 text-sm text-ink-500">{announcementMeta(announcement)}</p>
        </Link>
      )}

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3" data-testid="cousinade-tiles-list">
        {tiles.map(({ section, label, icon: Icon, summary }) => (
          <li key={section}>
            <Link to={`${base}/${section}`} className="card focus-ring flex h-full min-h-[88px] flex-col gap-1 !p-3 no-underline" data-testid={`cousinade-tile-${section}`}>
              <Icon className="h-6 w-6 text-warm-700" strokeWidth={1.75} aria-hidden />
              <span className="font-semibold text-ink-800">{label}</span>
              <span className="text-sm text-ink-500" data-testid={`cousinade-tile-summary-${section}`}>{summary}</span>
            </Link>
          </li>
        ))}
      </ul>

      {cousinade.practical_info && (
        <div className="card !p-4" data-testid="cousinade-practical-info">
          <h2 className="font-display text-lg font-semibold text-ink-800">Infos pratiques</h2>
          <p className="whitespace-pre-line break-words text-sm text-ink-700">{cousinade.practical_info}</p>
        </div>
      )}

      {group && (
        <Link to="/groupes" className={`${BUTTON} w-full`} data-testid="cousinade-whatsapp-link">
          <MessageCircle className="h-4 w-4 shrink-0" aria-hidden /> <span className="min-w-0 break-words">Groupe WhatsApp : {group.name}</span>
        </Link>
      )}

      {!past && <AlbumBlock cousinade={cousinade} />}
      <ManageBlock cousinade={cousinade} />
    </div>
  );
}

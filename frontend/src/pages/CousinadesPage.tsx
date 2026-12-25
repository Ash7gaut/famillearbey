import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ChevronRight, Plus } from 'lucide-react';
import { useAuthStore } from '../stores/authStore';
import { useCousinadeStore } from '../stores/cousinadeStore';
import type { CousinadeSummary } from '../types/cousinade';
import { countdownLabel, formatDateRange, formatPlace, plural } from '../lib/cousinadeUtils';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { CousinadeFormModal } from '../components/cousinade/CousinadeFormModal';
import { PhaseBadge, PRIMARY } from '../components/cousinade/ui';

const MY_STATUS = { yes: 'Tu viens', maybe: 'Tu viens peut-être', no: 'Tu ne viens pas' };

function CousinadeCard({ cousinade: c, featured = false }: { cousinade: CousinadeSummary; featured?: boolean }) {
  const countdown = countdownLabel(c);
  return (
    <Link
      to={`/cousinade/${c.id}`}
      data-testid={`cousinade-card-${c.id}`}
      className={`card focus-ring block space-y-2 no-underline ${featured ? '!border-warm-300 !p-5' : '!p-4'}`}
    >
      <div className="flex items-center justify-between gap-2">
        <PhaseBadge phase={c.phase} data-testid={`cousinade-phase-badge-${c.id}`} />
        <ChevronRight className="h-5 w-5 shrink-0 text-ink-400" aria-hidden />
      </div>
      {featured && countdown && (
        <p className="font-display text-3xl font-semibold text-warm-700" data-testid="cousinade-next-countdown">{countdown}</p>
      )}
      <p className={`break-words font-display font-semibold text-ink-800 ${featured ? 'text-2xl' : 'text-lg'}`}>{c.title}</p>
      <p className="text-sm text-ink-600">
        {formatDateRange(c.start_date, c.end_date)} · {formatPlace(c)}
      </p>
      <p className="text-sm text-ink-500">{plural(c.yes_count, 'présent')}</p>
      {c.phase !== 'past' && c.phase !== 'cancelled' && (
        <p
          className={`inline-block rounded-full px-3 py-1 text-sm font-semibold ${c.my_status ? 'bg-arbey-100 text-arbey-800' : 'bg-warm-100 text-warm-800'}`}
          data-testid={`cousinade-my-status-badge-${c.id}`}
        >
          {c.my_status ? MY_STATUS[c.my_status] : "Tu n'as pas encore répondu"}
        </p>
      )}
    </Link>
  );
}

export function CousinadesPage() {
  const session = useAuthStore((s) => s.session);
  const { list, loading, error, fetchList } = useCousinadeStore();
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (session) void fetchList();
  }, [session, fetchList]);

  if (!session) return <Navigate to="/login" replace />;
  if (loading && !creating) return <LoadingSpinner data-testid="cousinade-list-loading-spinner" />;

  const byDate = (a: CousinadeSummary, b: CousinadeSummary) => (a.start_date ?? '9999').localeCompare(b.start_date ?? '9999');
  const [next, ...upcoming] = list.filter((c) => c.phase !== 'past' && c.phase !== 'cancelled').sort(byDate);
  const past = list.filter((c) => c.phase === 'past' || c.phase === 'cancelled').sort((a, b) => byDate(b, a));

  return (
    <div className="mx-auto max-w-2xl space-y-6" data-testid="cousinade-list-page">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title" data-testid="cousinade-list-title">Cousinades</h1>
          <p className="page-subtitle">On se retrouve tous ? Prépare-la ici, de la date jusqu'aux comptes.</p>
        </div>
        <button type="button" className={PRIMARY} onClick={() => setCreating(true)} data-testid="cousinade-create-button">
          <Plus className="h-4 w-4" aria-hidden /> Nouvelle cousinade
        </button>
      </div>

      {error && (
        <div className="card text-center" role="alert" data-testid="cousinade-list-error">
          <p className="text-ink-600">{error}</p>
          <button type="button" onClick={() => void fetchList()} className="btn-secondary mt-3 min-h-[44px]" data-testid="cousinade-list-retry-button">
            Réessayer
          </button>
        </div>
      )}

      {!error && list.length === 0 && (
        <div className="card py-10 text-center" data-testid="cousinade-list-empty">
          <p className="font-medium text-ink-800">Aucune cousinade pour l'instant.</p>
          <p className="mt-1 text-sm text-ink-500">Lance la première : un nom suffit, la date se choisit ensemble.</p>
        </div>
      )}

      {next && (
        <section className="space-y-2" data-testid="cousinade-next">
          <h2 className="font-display text-lg font-semibold text-ink-800">La prochaine</h2>
          <CousinadeCard cousinade={next} featured />
        </section>
      )}
      {upcoming.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-display text-lg font-semibold text-ink-800">À venir</h2>
          <div className="space-y-3" data-testid="cousinade-upcoming-list">
            {upcoming.map((c) => <CousinadeCard key={c.id} cousinade={c} />)}
          </div>
        </section>
      )}
      {past.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-display text-lg font-semibold text-ink-800">Passées et annulées</h2>
          <div className="space-y-3" data-testid="cousinade-past-list">
            {past.map((c) => <CousinadeCard key={c.id} cousinade={c} />)}
          </div>
        </section>
      )}

      {creating && <CousinadeFormModal cousinade={null} onClose={() => setCreating(false)} />}
    </div>
  );
}

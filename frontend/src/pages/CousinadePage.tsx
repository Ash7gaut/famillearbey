import { useEffect, type ComponentType } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { useCousinadeStore } from '../stores/cousinadeStore';
import type { CousinadeDetail } from '../types/cousinade';
import { BackLink } from '../components/ui/BackLink';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { AnnoncesSection } from '../components/cousinade/AnnoncesSection';
import { ApporterSection } from '../components/cousinade/ApporterSection';
import { BudgetSection } from '../components/cousinade/BudgetSection';
import { CouchagesSection } from '../components/cousinade/CouchagesSection';
import { Overview, type Section } from '../components/cousinade/Overview';
import { PresentsSection } from '../components/cousinade/PresentsSection';
import { ProgrammeSection } from '../components/cousinade/ProgrammeSection';
import { SondageSection } from '../components/cousinade/SondageSection';
import { TachesSection } from '../components/cousinade/TachesSection';
import { TrajetsSection } from '../components/cousinade/TrajetsSection';

const SECTION_VIEWS: Record<Section, ComponentType<{ cousinade: CousinadeDetail }>> = {
  sondage: SondageSection,
  presents: PresentsSection,
  apporter: ApporterSection,
  programme: ProgrammeSection,
  trajets: TrajetsSection,
  couchages: CouchagesSection,
  taches: TachesSection,
  budget: BudgetSection,
  annonces: AnnoncesSection,
};

export function CousinadePage() {
  const { id = '', section } = useParams();
  const session = useAuthStore((s) => s.session);
  const { detail, loading, error, fetchDetail } = useCousinadeStore();

  // Rechargé à chaque changement d'écran : les autres répondent en parallèle.
  useEffect(() => {
    if (session) void fetchDetail(id);
    window.scrollTo(0, 0);
  }, [session, id, section, fetchDetail]);

  if (!session) return <Navigate to="/login" replace />;
  const View = section ? SECTION_VIEWS[section as Section] : Overview;
  if (!View) return <Navigate to={`/cousinade/${id}`} replace />;

  const cousinade = detail?.id === id ? detail : null;

  return (
    <div className="mx-auto max-w-2xl space-y-3" data-testid="cousinade-page">
      <BackLink
        to={section ? `/cousinade/${id}` : '/cousinade'}
        label={section ? cousinade?.title ?? 'Retour' : 'Toutes les cousinades'}
        data-testid="cousinade-back-link"
      />
      {error && (
        <div className="card text-center" role="alert" data-testid="cousinade-error">
          <p className="text-ink-600">{error}</p>
          <button type="button" onClick={() => void fetchDetail(id)} className="btn-secondary mt-3 min-h-[44px]" data-testid="cousinade-retry-button">
            Réessayer
          </button>
        </div>
      )}
      {!cousinade && loading && <LoadingSpinner data-testid="cousinade-loading-spinner" />}
      {cousinade && <View key={`${id}-${section ?? ''}`} cousinade={cousinade} />}
    </div>
  );
}

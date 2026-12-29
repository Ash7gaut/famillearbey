import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { useAlbumStore } from '../stores/albumStore';
import { AlbumCard } from '../components/albums/AlbumCard';
import { AlbumFormModal } from '../components/albums/AlbumFormModal';
import { AlbumToolbar, filterAlbums, NO_FILTERS } from '../components/albums/AlbumFilters';
import { groupAlbumsByYear } from '../components/albums/albumUtils';
import { ErrorMessage } from '../components/ui/ErrorMessage';
import { useAuthReady } from '../hooks/useAuthReady';

const GRID = 'grid grid-cols-2 gap-x-3 gap-y-4 sm:gap-x-4 lg:grid-cols-3';

export function AlbumsPage() {
  const { albums, albumsLoaded, error, fetchAlbums } = useAlbumStore();
  const { member } = useAuthReady();
  const [showForm, setShowForm] = useState(false);
  const [filters, setFilters] = useState(NO_FILTERS);
  const newButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    fetchAlbums();
  }, [fetchAlbums]);

  const filteredAlbums = useMemo(
    () => filterAlbums(albums, filters, member?.id),
    [albums, filters, member?.id],
  );

  const closeForm = () => {
    setShowForm(false);
    newButtonRef.current?.focus();
  };

  return (
    <div className="space-y-4" data-testid="albums-page">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title" data-testid="albums-title">Albums photos</h1>
        <button
          ref={newButtonRef}
          type="button"
          onClick={() => setShowForm(true)}
          className="btn-primary min-h-[44px] shrink-0"
          data-testid="albums-new-button"
        >
          <Plus className="h-4 w-4" aria-hidden />
          Nouvel album
        </button>
      </div>

      {showForm && <AlbumFormModal onClose={closeForm} />}

      {error && <ErrorMessage message={error} onRetry={fetchAlbums} />}

      {!albumsLoaded && albums.length === 0 ? (
        !error && (
          <div className={GRID} data-testid="albums-loading-spinner" role="status" aria-label="Chargement des albums">
            {[0, 1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="motion-safe:animate-pulse" aria-hidden>
                <div className="aspect-square rounded-2xl bg-cream-300/70 sm:aspect-[4/3]" />
                <div className="mt-2 h-4 w-3/4 rounded bg-cream-300/70" />
                <div className="mt-1 h-3 w-1/2 rounded bg-cream-300/70" />
              </div>
            ))}
          </div>
        )
      ) : albums.length === 0 ? (
        <div className="card py-12 text-center" data-testid="albums-empty">
          <p className="text-ink-600">Rassemblez ici les photos d'un moment de famille.</p>
          <button type="button" onClick={() => setShowForm(true)} className="btn-primary mt-4 min-h-[44px]" data-testid="albums-empty-new-button">
            <Plus className="h-4 w-4" aria-hidden />
            Créer un album
          </button>
        </div>
      ) : (
        <>
          <AlbumToolbar albums={albums} filters={filters} currentMemberId={member?.id} onChange={setFilters} />
          {filteredAlbums.length === 0 ? (
            <div className="card py-12 text-center" data-testid="albums-filtered-empty">
              <p className="text-ink-600">Aucun album ne correspond à votre recherche.</p>
              <button type="button" onClick={() => setFilters(NO_FILTERS)} className="btn-secondary mt-4 min-h-[44px]" data-testid="albums-reset-filters-button">
                Tout réafficher
              </button>
            </div>
          ) : (
            <div className="space-y-6" data-testid="album-list">
              {groupAlbumsByYear(filteredAlbums).map(([year, yearAlbums]) => (
                <section key={year} className="space-y-3" data-testid={`albums-year-${year}`}>
                  <h2 className="font-display text-lg font-semibold">{year}</h2>
                  <div className={GRID}>
                    {yearAlbums.map((album) => (
                      <AlbumCard key={album.id} album={album} />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

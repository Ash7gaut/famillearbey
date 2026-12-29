import { useEffect, useRef, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import type { Album, AlbumCreator, AlbumVisibility } from '../../types';
import { memberFullName } from '../profile/memberUtils';
import { INPUT } from '../cousinade/ui';
import { normalizeText } from './albumUtils';

export type AlbumVisibilityFilter = 'all' | AlbumVisibility;
export type AlbumCreatorFilter = 'all' | 'mine' | string;

export interface AlbumFilterState {
  search: string;
  visibility: AlbumVisibilityFilter;
  creator: AlbumCreatorFilter;
}

export const NO_FILTERS: AlbumFilterState = { search: '', visibility: 'all', creator: 'all' };

const VISIBILITY_OPTIONS: { value: AlbumVisibilityFilter; label: string }[] = [
  { value: 'all', label: 'Tous' },
  { value: 'family', label: 'Famille' },
  { value: 'close_family', label: 'Petite famille' },
];

function getUniqueCreators(albums: Album[]): AlbumCreator[] {
  const seen = new Set<string>();
  const creators: AlbumCreator[] = [];

  for (const album of albums) {
    if (!album.creator || seen.has(album.creator.id)) continue;
    seen.add(album.creator.id);
    creators.push(album.creator);
  }

  return creators.sort((a, b) =>
    memberFullName(a).localeCompare(memberFullName(b), 'fr', { sensitivity: 'base' }),
  );
}

export function filterAlbums(albums: Album[], filters: AlbumFilterState, currentMemberId?: string): Album[] {
  const query = normalizeText(filters.search.trim());

  return albums.filter((album) => {
    if (filters.visibility !== 'all' && album.visibility !== filters.visibility) return false;

    if (filters.creator === 'mine') {
      if (!currentMemberId || album.created_by !== currentMemberId) return false;
    } else if (filters.creator !== 'all' && album.created_by !== filters.creator) {
      return false;
    }

    if (!query) return true;
    const creator = album.creator ? memberFullName(album.creator) : '';
    return normalizeText(`${album.title} ${album.description ?? ''} ${creator}`).includes(query);
  });
}

function FilterChip({ label, onRemove, testId }: { label: string; onRemove: () => void; testId: string }) {
  return (
    <button
      type="button"
      onClick={onRemove}
      aria-label={`Retirer le filtre : ${label}`}
      data-testid={testId}
      className="focus-ring inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-full border border-warm-200 bg-warm-50 px-4 text-sm font-medium text-warm-800"
    >
      <span className="truncate">{label}</span>
      <X className="h-4 w-4 shrink-0" aria-hidden />
    </button>
  );
}

interface AlbumToolbarProps {
  albums: Album[];
  filters: AlbumFilterState;
  currentMemberId?: string;
  onChange: (filters: AlbumFilterState) => void;
}

/** Recherche, filtres repliés (popover, ou feuille en bas sur mobile) et rappel des filtres actifs. */
export function AlbumToolbar({ albums, filters, currentMemberId, onChange }: AlbumToolbarProps) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const creators = getUniqueCreators(albums);
  const hasMine = !!currentMemberId && albums.some((album) => album.created_by === currentMemberId);
  const activeCount = [filters.visibility, filters.creator].filter((value) => value !== 'all').length;
  const selectedCreator = creators.find((creator) => creator.id === filters.creator);

  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  return (
    <div className="space-y-2">
      <div className="relative flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden />
          <input
            type="search"
            value={filters.search}
            onChange={(e) => onChange({ ...filters, search: e.target.value })}
            placeholder="Rechercher un album"
            aria-label="Rechercher un album"
            data-testid="albums-search-input"
            className={`${INPUT} !pl-9`}
          />
        </div>

        <button
          ref={buttonRef}
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-haspopup="dialog"
          data-testid="albums-filter-button"
          className={`btn-secondary min-h-[44px] min-w-[44px] shrink-0 !px-3 ${open ? 'relative z-50' : ''}`}
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden />
          <span className="sr-only sm:not-sr-only">Filtrer</span>
          {activeCount > 0 && (
            <span className="inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-warm-600 px-1 text-xs font-semibold text-white" data-testid="albums-filter-count">
              {activeCount}
            </span>
          )}
        </button>

        {open && (
          <>
            <div className="fixed inset-0 z-40 bg-black/40 sm:bg-transparent" onClick={close} aria-hidden />
            <div
              ref={panelRef}
              tabIndex={-1}
              role="dialog"
              aria-label="Filtres"
              data-testid="albums-filter-panel"
              className="fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] space-y-4 overflow-y-auto rounded-t-2xl border border-cream-300 bg-cream-50 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-xl outline-none sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 sm:rounded-2xl sm:pb-4"
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-lg font-semibold">Filtres</h2>
                <button
                  type="button"
                  onClick={close}
                  aria-label="Fermer"
                  data-testid="albums-filter-close-button"
                  className="focus-ring flex h-11 w-11 items-center justify-center rounded-lg text-ink-500"
                >
                  <X className="h-5 w-5" aria-hidden />
                </button>
              </div>

              <div>
                <p className="mb-1 text-sm font-medium text-ink-600">Visibilité</p>
                <div role="group" aria-label="Visibilité" className="grid grid-cols-3 gap-1 rounded-xl bg-cream-200 p-1">
                  {VISIBILITY_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={filters.visibility === option.value}
                      onClick={() => onChange({ ...filters, visibility: option.value })}
                      data-testid={`album-visibility-filter-${option.value}`}
                      className={`focus-ring min-h-[44px] rounded-lg px-1 text-sm font-semibold ${
                        filters.visibility === option.value ? 'bg-cream-50 text-warm-800 shadow-sm ring-1 ring-warm-300' : 'text-ink-600'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block space-y-1">
                <span className="text-sm font-medium text-ink-600">Créateur</span>
                <select
                  value={filters.creator}
                  onChange={(e) => onChange({ ...filters, creator: e.target.value })}
                  data-testid="album-creator-filter-select"
                  className={INPUT}
                >
                  <option value="all">Tous les créateurs</option>
                  {hasMine && <option value="mine">Mes albums</option>}
                  {creators.map((creator) => (
                    <option key={creator.id} value={creator.id}>
                      {memberFullName(creator)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </>
        )}
      </div>

      {activeCount > 0 && (
        <div className="flex flex-wrap gap-2">
          {filters.visibility !== 'all' && (
            <FilterChip
              label={filters.visibility === 'family' ? 'Toute la famille' : 'Petite famille'}
              onRemove={() => onChange({ ...filters, visibility: 'all' })}
              testId="albums-active-filter-visibility"
            />
          )}
          {filters.creator !== 'all' && (
            <FilterChip
              label={selectedCreator ? memberFullName(selectedCreator) : 'Mes albums'}
              onRemove={() => onChange({ ...filters, creator: 'all' })}
              testId="albums-active-filter-creator"
            />
          )}
        </div>
      )}
    </div>
  );
}

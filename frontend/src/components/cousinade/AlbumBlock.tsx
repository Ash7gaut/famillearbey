import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Images } from 'lucide-react';
import { useAlbumStore } from '../../stores/albumStore';
import { useCousinadeStore } from '../../stores/cousinadeStore';
import type { CousinadeDetail } from '../../types/cousinade';
import { BUTTON, ErrorBanner, INPUT, PRIMARY, useAction } from './ui';

export function AlbumBlock({ cousinade }: { cousinade: CousinadeDetail }) {
  const write = useCousinadeStore((s) => s.write);
  const { albums, fetchAlbums, createAlbum } = useAlbumStore();
  const { busy, error, run } = useAction();
  const canLink = cousinade.can_manage && cousinade.phase !== 'cancelled';

  useEffect(() => {
    if (canLink && !cousinade.album_id) void fetchAlbums();
  }, [canLink, cousinade.album_id, fetchAlbums]);

  if (!cousinade.album_id && !canLink) return null;

  const link = (albumId: string | null) => run(() => write('patch', '', { album_id: albumId }));

  return (
    <div className="card space-y-3 !p-4" data-testid="cousinade-album-block">
      <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-ink-800">
        <Images className="h-5 w-5 text-warm-700" aria-hidden /> Les photos
      </h2>
      <ErrorBanner message={error} data-testid="cousinade-album-error" />
      {cousinade.album_id ? (
        <>
          <Link to={`/albums/${cousinade.album_id}`} className={`${PRIMARY} w-full`} data-testid="cousinade-album-link">
            Voir l'album et ajouter des photos
          </Link>
          {canLink && (
            <button type="button" disabled={busy} className={`${BUTTON} w-full`} onClick={() => link(null)} data-testid="cousinade-album-unlink-button">
              Détacher l'album
            </button>
          )}
        </>
      ) : (
        <>
          <button
            type="button"
            disabled={busy}
            className={`${PRIMARY} w-full`}
            data-testid="cousinade-album-create-button"
            onClick={() =>
              run(async () => {
                const album = await createAlbum({ title: cousinade.title, ...(cousinade.start_date ? { event_date: cousinade.start_date } : {}) });
                await write('patch', '', { album_id: album.id });
              })
            }
          >
            Créer l'album de la cousinade
          </button>
          {albums.length > 0 && (
            <select value="" disabled={busy} onChange={(e) => e.target.value && link(e.target.value)} aria-label="Lier un album existant" className={INPUT} data-testid="cousinade-album-select">
              <option value="">Ou choisir un album existant…</option>
              {albums.map((a) => (
                <option key={a.id} value={a.id}>{a.title}</option>
              ))}
            </select>
          )}
        </>
      )}
    </div>
  );
}

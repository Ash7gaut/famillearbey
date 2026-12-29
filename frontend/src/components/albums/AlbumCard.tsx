import { Link } from 'react-router-dom';
import { Images } from 'lucide-react';
import type { Album } from '../../types';
import { AlbumVisibilityBadge } from './AlbumVisibilityBadge';
import { albumDate } from './albumUtils';

export function AlbumCard({ album }: { album: Album }) {
  const date = albumDate(album).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

  return (
    <Link to={`/albums/${album.id}`} className="focus-ring group block min-w-0 rounded-2xl" data-testid={`album-card-${album.id}`}>
      <div className="card-photo relative aspect-square sm:aspect-[4/3]">
        {album.cover_url ? (
          <img
            src={album.cover_url}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover motion-safe:transition motion-safe:duration-500 motion-safe:group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-ink-400">
            <Images className="h-10 w-10" strokeWidth={1.25} aria-hidden />
          </div>
        )}
        {album.visibility === 'close_family' && (
          <div className="absolute left-2 top-2">
            <AlbumVisibilityBadge visibility={album.visibility} className="shadow-sm" />
          </div>
        )}
      </div>
      <h3 className="mt-2 line-clamp-2 break-words font-display text-sm font-semibold text-ink-800 sm:text-base" data-testid={`album-card-title-${album.id}`}>
        {album.title}
      </h3>
      <p className="truncate text-xs text-ink-500">
        {date}
        {album.creator && ` · ${album.creator.first_name}`}
      </p>
    </Link>
  );
}

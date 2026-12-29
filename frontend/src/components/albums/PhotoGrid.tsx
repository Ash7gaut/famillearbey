import { MessageCircle } from 'lucide-react';
import type { Photo } from '../../types';

export function PhotoGrid({ photos, onOpen }: { photos: Photo[]; onOpen: (photoId: string) => void }) {
  return (
    <div className="grid grid-cols-3 gap-1 sm:grid-cols-4 sm:gap-1.5 lg:grid-cols-5" data-testid="photo-list">
      {photos.map((photo, index) => (
        <div key={photo.id} data-testid={`photo-${photo.id}`} className="relative aspect-square bg-cream-200">
          <button
            type="button"
            onClick={() => onOpen(photo.id)}
            data-testid={`photo-open-button-${photo.id}`}
            aria-label={`Ouvrir la photo ${index + 1} sur ${photos.length}${photo.caption ? ` : ${photo.caption}` : ''}${photo.latest_comment ? ' (commentée)' : ''}`}
            className="focus-ring block h-full w-full cursor-zoom-in focus-visible:relative focus-visible:z-10"
          >
            <img src={photo.url} alt="" loading="lazy" className="h-full w-full object-cover" />
          </button>
          {photo.latest_comment && (
            <span
              className="pointer-events-none absolute bottom-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white"
              data-testid={`photo-comment-indicator-${photo.id}`}
              aria-hidden
            >
              <MessageCircle className="h-3.5 w-3.5" />
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

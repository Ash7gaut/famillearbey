import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Download, MessageCircle, Trash2, X } from 'lucide-react';
import type { Photo } from '../../types';
import { PhotoCommentsPanel } from '../comments/PhotoCommentsPanel';

interface AlbumLightboxProps {
  photos: Photo[];
  index: number;
  deleting: boolean;
  onClose: () => void;
  onSelect: (photoId: string) => void;
  onDelete: (photoId: string) => void;
}

const SWIPE_DISTANCE = 50;

const BUTTON =
  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white outline-none hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white disabled:opacity-50';

/** Visionneuse plein écran : photo sur fond noir, commentaires repliés sur mobile, à droite sur desktop. */
export function AlbumLightbox({ photos, index, deleting, onClose, onSelect, onDelete }: AlbumLightboxProps) {
  const photo = photos[index];
  const previous = photos[index - 1];
  const next = photos[index + 1];
  const [commentsOpen, setCommentsOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const swipeStart = useRef<{ id: number; x: number; y: number } | null>(null);
  const alt = photo.caption ?? 'Photo';

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();

      if (event.key === 'Tab') {
        // Le focus reste dans la visionneuse.
        const focusable = [...(dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], textarea') ?? [])]
          .filter((element) => element.offsetParent !== null);
        const edge = event.shiftKey ? focusable[0] : focusable[focusable.length - 1];
        if (document.activeElement === edge || !dialogRef.current?.contains(document.activeElement)) {
          event.preventDefault();
          focusable[event.shiftKey ? focusable.length - 1 : 0]?.focus();
        }
      }

      if ((event.target as HTMLElement).closest('input, textarea, select, [contenteditable="true"]')) return;
      if (event.key === 'ArrowLeft' && previous) onSelect(previous.id);
      if (event.key === 'ArrowRight' && next) onSelect(next.id);
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose, onSelect, previous, next]);

  useEffect(() => {
    for (const neighbour of [previous, next]) {
      if (neighbour) new Image().src = neighbour.url;
    }
  }, [previous, next]);

  function handlePointerDown(event: React.PointerEvent) {
    // Un second doigt (pinch) annule le balayage.
    swipeStart.current =
      event.isPrimary && event.pointerType !== 'mouse'
        ? { id: event.pointerId, x: event.clientX, y: event.clientY }
        : null;
  }

  function handlePointerUp(event: React.PointerEvent) {
    const start = swipeStart.current;
    swipeStart.current = null;
    // Photo zoomée : le doigt sert à se déplacer dedans.
    if (!start || start.id !== event.pointerId || (window.visualViewport?.scale ?? 1) > 1) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < SWIPE_DISTANCE || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const target = dx < 0 ? next : previous;
    if (target) onSelect(target.id);
  }

  return createPortal(
    <div
      ref={dialogRef}
      className="fixed inset-x-0 top-0 z-[100] flex h-[100dvh] flex-col bg-black lg:flex-row"
      data-testid="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={alt}
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:h-full">
        <div className="flex items-center gap-2 px-2 pb-1 pt-[max(0.25rem,env(safe-area-inset-top))]">
          <button ref={closeRef} type="button" onClick={onClose} className={BUTTON} aria-label="Fermer" data-testid="lightbox-close-button">
            <X className="h-6 w-6" aria-hidden />
          </button>
          <p className="flex-1 text-center text-sm font-medium text-white" aria-live="polite" data-testid="lightbox-position">
            {index + 1} / {photos.length}
          </p>
          <a
            href={photo.url}
            download
            target="_blank"
            rel="noreferrer"
            className={BUTTON}
            aria-label="Télécharger l'original"
            data-testid="lightbox-download-link"
          >
            <Download className="h-5 w-5" aria-hidden />
          </a>
          {photo.can_delete && (
            <button type="button" onClick={() => onDelete(photo.id)} disabled={deleting} className={BUTTON} aria-label="Supprimer la photo" data-testid="lightbox-delete-button">
              <Trash2 className="h-5 w-5" aria-hidden />
            </button>
          )}
          <button
            type="button"
            onClick={() => setCommentsOpen(!commentsOpen)}
            aria-expanded={commentsOpen}
            aria-label="Commentaires"
            className={`${BUTTON} lg:hidden ${commentsOpen ? 'bg-white/20' : ''}`}
            data-testid="lightbox-comments-button"
          >
            <MessageCircle className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <div
          className={`relative min-h-0 flex-1 touch-pan-y touch-pinch-zoom select-none ${commentsOpen ? '' : 'mb-[env(safe-area-inset-bottom)]'}`}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => (swipeStart.current = null)}
        >
          <img src={photo.url} alt={alt} draggable={false} className="absolute inset-0 h-full w-full object-contain" data-testid="lightbox-image" />
          {previous && (
            <button type="button" onClick={() => onSelect(previous.id)} className={`${BUTTON} absolute left-2 top-1/2 -translate-y-1/2 bg-black/50`} aria-label="Photo précédente" data-testid="lightbox-previous-button">
              <ChevronLeft className="h-6 w-6" aria-hidden />
            </button>
          )}
          {next && (
            <button type="button" onClick={() => onSelect(next.id)} className={`${BUTTON} absolute right-2 top-1/2 -translate-y-1/2 bg-black/50`} aria-label="Photo suivante" data-testid="lightbox-next-button">
              <ChevronRight className="h-6 w-6" aria-hidden />
            </button>
          )}
          {photo.caption && (
            <p className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/60 px-4 py-2 text-center text-sm text-white" data-testid="lightbox-caption">
              {photo.caption}
            </p>
          )}
        </div>
      </div>

      <div
        className={`${commentsOpen ? 'flex' : 'hidden'} h-[60dvh] shrink-0 overflow-hidden rounded-t-2xl pb-[env(safe-area-inset-bottom)] bg-cream-50 lg:flex lg:h-full lg:w-96 lg:rounded-none lg:pb-0`}
      >
        <PhotoCommentsPanel key={photo.id} photoId={photo.id} />
      </div>
    </div>,
    document.body,
  );
}

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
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

/** Balayage : passage à la voisine au-delà de 20 % de la largeur, ou sur un geste vif. */
const SWIPE_RATIO = 0.2;
const FLICK_SPEED = 0.4; // px/ms
const FLICK_DISTANCE = 20;
const SLIDE_GAP = 16;
const SLIDE_MS = 220;

const BUTTON =
  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white outline-none hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white disabled:opacity-50';

/** À la souris : visibles. Au doigt : on balaie, elles restent pour les lecteurs d'écran et le clavier. */
const ARROW = `${BUTTON} absolute top-1/2 -translate-y-1/2 bg-black/50 [@media(pointer:coarse)]:[&:not(:focus-visible)]:sr-only`;

interface Swipe {
  id: number;
  x: number;
  y: number;
  /** Décalage de la piste au début du geste (animation précédente interrompue). */
  base: number;
  offset: number;
  horizontal: boolean;
  /** Point récent, pour mesurer la vitesse au relâchement. */
  sample: { x: number; time: number };
}

/** Visionneuse plein écran : photo sur fond noir, commentaires repliés sur mobile, à droite sur desktop. */
export function AlbumLightbox({ photos, index, deleting, onClose, onSelect, onDelete }: AlbumLightboxProps) {
  const photo = photos[index];
  const previous = photos[index - 1];
  const next = photos[index + 1];
  const [commentsOpen, setCommentsOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const swipe = useRef<Swipe | null>(null);
  /** Décalage à reprendre après un changement de photo par balayage, pour un mouvement continu. */
  const slideFrom = useRef<number | null>(null);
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

  function placeTrack(offset: number, animate = false) {
    const track = trackRef.current;
    if (!track) return;
    const smooth = animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.style.transition = smooth ? `transform ${SLIDE_MS}ms ease-out` : 'none';
    track.style.transform = `translateX(${offset}px)`;
  }

  useLayoutEffect(() => {
    // Un geste en cours sur l'ancienne photo (clavier, suppression) est abandonné.
    swipe.current = null;
    const from = slideFrom.current;
    slideFrom.current = null;
    placeTrack(from ?? 0);
    if (from === null) return;
    void trackRef.current?.offsetWidth; // fige le point de départ avant d'animer
    placeTrack(0, true);
  }, [photo.id]);

  function cancelSwipe() {
    if (!swipe.current) return;
    swipe.current = null;
    placeTrack(0, true);
  }

  function handlePointerDown(event: React.PointerEvent) {
    // Un second doigt (pinch) annule ; photo zoomée, le doigt sert à se déplacer dedans.
    if (!event.isPrimary) return cancelSwipe();
    if (event.pointerType === 'mouse' || (window.visualViewport?.scale ?? 1) > 1 || !trackRef.current) return;
    const base = new DOMMatrix(getComputedStyle(trackRef.current).transform).m41;
    placeTrack(base);
    swipe.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      base,
      offset: base,
      horizontal: false,
      sample: { x: event.clientX, time: event.timeStamp },
    };
  }

  function handlePointerMove(event: React.PointerEvent) {
    const gesture = swipe.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (!gesture.horizontal) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
      // Verrouillage d'axe : un geste surtout vertical n'est pas un balayage.
      if (Math.abs(dx) < Math.abs(dy) * 1.5) return cancelSwipe();
      gesture.horizontal = true;
    }
    if (event.timeStamp - gesture.sample.time > 100) gesture.sample = { x: event.clientX, time: event.timeStamp };
    const offset = gesture.base + dx;
    // Résistance élastique à la première et à la dernière photo.
    gesture.offset = (offset > 0 ? previous : next) ? offset : offset * 0.3;
    placeTrack(gesture.offset);
  }

  function handlePointerUp(event: React.PointerEvent) {
    const gesture = swipe.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    const width = trackRef.current?.clientWidth ?? 0;
    const dx = event.clientX - gesture.x;
    const speed = (event.clientX - gesture.sample.x) / Math.max(event.timeStamp - gesture.sample.time, 1);
    const flick = Math.abs(speed) > FLICK_SPEED;
    const passed = flick
      ? Math.sign(speed) === Math.sign(dx) && Math.abs(dx) > FLICK_DISTANCE
      : Math.abs(dx) > width * SWIPE_RATIO;
    const target = dx < 0 ? next : previous;
    if (!gesture.horizontal || !passed || !target) {
      swipe.current = null;
      placeTrack(0, true);
      return;
    }
    swipe.current = null;
    slideFrom.current = gesture.offset + (dx < 0 ? 1 : -1) * (width + SLIDE_GAP);
    onSelect(target.id);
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
          className={`relative min-h-0 flex-1 overflow-hidden touch-pan-y touch-pinch-zoom select-none ${commentsOpen ? '' : 'mb-[env(safe-area-inset-bottom)]'}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={cancelSwipe}
        >
          <div ref={trackRef} className="absolute inset-0">
            {/* Clé par photo : les images restent montées quand elles changent de place. */}
            {[previous, photo, next].map(
              (slide, position) =>
                slide && (
                  <img
                    key={slide.id}
                    src={slide.url}
                    alt={slide === photo ? alt : ''}
                    aria-hidden={slide === photo ? undefined : true}
                    draggable={false}
                    className="absolute top-0 h-full w-full object-contain"
                    style={{ left: `calc(${position - 1} * (100% + ${SLIDE_GAP}px))` }}
                    data-testid={slide === photo ? 'lightbox-image' : undefined}
                  />
                ),
            )}
          </div>
          {previous && (
            <button type="button" onClick={() => onSelect(previous.id)} className={`${ARROW} left-2`} aria-label="Photo précédente" data-testid="lightbox-previous-button">
              <ChevronLeft className="h-6 w-6" aria-hidden />
            </button>
          )}
          {next && (
            <button type="button" onClick={() => onSelect(next.id)} className={`${ARROW} right-2`} aria-label="Photo suivante" data-testid="lightbox-next-button">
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

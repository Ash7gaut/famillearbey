import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { BUTTON, ErrorBanner, PRIMARY, useAction } from './ui';

interface FormModalProps {
  title: string;
  /** Préfixe des data-testid : `<testId>-modal`, `-submit-button`… */
  testId: string;
  submitLabel?: string;
  /** Lève une erreur pour l'afficher ; la modale se ferme en cas de succès. */
  onSubmit: () => Promise<unknown>;
  onClose: () => void;
  children: ReactNode;
}

/** Feuille en bas d'écran sur mobile : contenu défilant, boutons toujours visibles. */
export function FormModal({ title, testId, submitLabel = 'Enregistrer', onSubmit, onClose, children }: FormModalProps) {
  const { busy, error, run } = useAction();

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (await run(onSubmit)) onClose();
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
      data-testid={`${testId}-overlay`}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        noValidate
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-testid={`${testId}-modal`}
        className="flex max-h-[94dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-cream-300 bg-cream-50 shadow-xl sm:max-h-[90dvh] sm:rounded-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-cream-300/60 px-4 py-2">
          <h2 className="min-w-0 break-words font-display text-lg font-semibold text-ink-800" data-testid={`${testId}-title`}>{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            data-testid={`${testId}-close-button`}
            className="focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-ink-500"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4">{children}</div>

        <div className="space-y-2 border-t border-cream-300/60 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <ErrorBanner message={error} data-testid={`${testId}-error`} />
          <div className="flex justify-end gap-2">
            <button type="button" className={BUTTON} onClick={onClose} data-testid={`${testId}-cancel-button`}>
              Annuler
            </button>
            <button type="submit" className={`${PRIMARY} flex-1 sm:flex-none`} disabled={busy} data-testid={`${testId}-submit-button`}>
              {busy ? 'Enregistrement…' : submitLabel}
            </button>
          </div>
        </div>
      </form>
    </div>,
    document.body,
  );
}

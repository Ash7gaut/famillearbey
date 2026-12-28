import { useState, type ReactNode } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { MemberAvatar } from '../profile/MemberAvatar';
import type { Answer, CousinadePhase, PersonRef } from '../../types/cousinade';
import { PHASE_LABELS, personName } from '../../lib/cousinadeUtils';

/** Champs confortables au doigt ; 16 px sur mobile pour éviter le zoom iOS. */
export const INPUT = 'input-field min-h-[44px] min-w-0 !text-base dark:[color-scheme:dark] sm:!text-sm';

export const BUTTON = 'btn-secondary min-h-[44px]';
export const PRIMARY = 'btn-primary min-h-[44px]';

export const ANSWER_LABELS: Record<Answer, string> = { yes: 'Oui', maybe: 'Peut-être', no: 'Non' };

/** Couleurs des réponses, lisibles en clair comme en sombre. */
export const ANSWER_SELECTED: Record<Answer, string> = {
  yes: 'border-arbey-700 bg-arbey-700 text-cream-50',
  maybe: 'border-warm-500 bg-warm-100 text-warm-800',
  no: 'border-ink-700 bg-ink-700 text-cream-50',
};

const PHASE_CLASSES: Record<CousinadePhase, string> = {
  planning: 'bg-warm-100 text-warm-800',
  confirmed: 'bg-arbey-100 text-arbey-800',
  live: 'bg-arbey-700 text-cream-50',
  past: 'bg-cream-200 text-ink-700',
  cancelled: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200',
};

export function PhaseBadge({ phase, 'data-testid': testId }: { phase: CousinadePhase; 'data-testid': string }) {
  return (
    <span className={`inline-flex shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${PHASE_CLASSES[phase]}`} data-testid={testId}>
      {PHASE_LABELS[phase]}
    </span>
  );
}

export function ErrorBanner({ message, 'data-testid': testId }: { message: string | null; 'data-testid': string }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      data-testid={testId}
      className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200"
    >
      {message}
    </div>
  );
}

export function EmptyState({ title, text, 'data-testid': testId }: { title: string; text?: string; 'data-testid': string }) {
  return (
    <div className="card py-8 text-center" data-testid={testId}>
      <p className="font-medium text-ink-800">{title}</p>
      {text && <p className="mt-1 text-sm text-ink-500">{text}</p>}
    </div>
  );
}

export function SectionHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="font-display text-xl font-semibold text-ink-800">{title}</h1>
        {subtitle && <p className="page-subtitle">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

export function PersonLine({ person, children }: { person: PersonRef; children?: ReactNode }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <MemberAvatar member={person} size="md" data-testid="cousinade-avatar" />
      <span className="min-w-0">
        <span className="block break-words text-sm font-medium text-ink-800">{personName(person)}</span>
        {children}
      </span>
    </span>
  );
}

/** Exécute une écriture en gardant l'état « en cours » et le message d'erreur. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (err) {
      setError((err as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, run };
}

/** Bouton en deux temps : le second appui confirme. */
export function ConfirmButton({
  onConfirm,
  children,
  confirmLabel,
  disabled,
  className = BUTTON,
  label,
  'data-testid': testId,
}: {
  onConfirm: () => void;
  children: ReactNode;
  confirmLabel: string;
  disabled?: boolean;
  className?: string;
  /** Nom accessible d'un bouton sans texte. */
  label?: string;
  'data-testid': string;
}) {
  const [armed, setArmed] = useState(false);
  if (!armed) {
    return (
      <button type="button" className={className} disabled={disabled} aria-label={label} onClick={() => setArmed(true)} data-testid={testId}>
        {children}
      </button>
    );
  }
  return (
    <span className="flex flex-wrap items-center justify-center gap-2">
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setArmed(false);
          onConfirm();
        }}
        data-testid={`${testId}-confirm`}
        className="focus-ring min-h-[44px] rounded-xl bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700"
      >
        {confirmLabel}
      </button>
      <button type="button" className={BUTTON} onClick={() => setArmed(false)} data-testid={`${testId}-abort`}>
        Non
      </button>
    </span>
  );
}

const ICON_BUTTON = 'focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-xl';

/** Modifier / supprimer un élément de liste. */
export function RowActions({
  testId,
  id,
  onEdit,
  onDelete,
  disabled,
}: {
  testId: string;
  id: string;
  onEdit?: () => void;
  onDelete: () => void;
  disabled?: boolean;
}) {
  return (
    <span className="flex shrink-0 flex-wrap items-center justify-end gap-1">
      {onEdit && (
        <button type="button" onClick={onEdit} aria-label="Modifier" data-testid={`${testId}-edit-button-${id}`} className={`${ICON_BUTTON} text-ink-500 hover:bg-cream-200`}>
          <Pencil className="h-4 w-4" aria-hidden />
        </button>
      )}
      <ConfirmButton
        onConfirm={onDelete}
        disabled={disabled}
        label="Supprimer"
        confirmLabel="Supprimer ?"
        className={`${ICON_BUTTON} text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50`}
        data-testid={`${testId}-delete-button-${id}`}
      >
        <Trash2 className="h-4 w-4" aria-hidden />
      </ConfirmButton>
    </span>
  );
}

/** Choix exclusif sous forme de gros boutons. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  'data-testid': testId,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
  'data-testid': string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-cream-200 p-1" data-testid={testId}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          data-testid={`${testId}-${o.value}`}
          className={`focus-ring min-h-[44px] rounded-lg px-2 text-sm font-semibold ${
            value === o.value ? 'bg-cream-50 text-warm-800 shadow-sm ring-1 ring-warm-300' : 'text-ink-600'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Stepper({
  value,
  min,
  max,
  onChange,
  label,
  disabled,
  'data-testid': testId,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  label: string;
  disabled?: boolean;
  'data-testid': string;
}) {
  const button =
    'focus-ring flex h-11 w-11 items-center justify-center rounded-xl border border-cream-400 bg-cream-50 text-xl font-semibold text-ink-800 disabled:opacity-40';
  return (
    <div className="flex items-center gap-2" data-testid={testId}>
      <button type="button" className={button} disabled={disabled || value <= min} onClick={() => onChange(value - 1)} aria-label={`Moins : ${label}`} data-testid={`${testId}-minus-button`}>
        −
      </button>
      <span className="min-w-[2ch] text-center text-base font-semibold text-ink-800" data-testid={`${testId}-value`}>
        {value}
      </span>
      <button type="button" className={button} disabled={disabled || value >= max} onClick={() => onChange(value + 1)} aria-label={`Plus : ${label}`} data-testid={`${testId}-plus-button`}>
        +
      </button>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block min-w-0 space-y-1">
      <span className="text-sm font-medium text-ink-600">{label}</span>
      {children}
    </label>
  );
}

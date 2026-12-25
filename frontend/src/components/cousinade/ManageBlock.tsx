import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Pencil } from 'lucide-react';
import { useCousinadeStore } from '../../stores/cousinadeStore';
import type { CousinadeDetail, CousinadeStatus } from '../../types/cousinade';
import { CousinadeFormModal } from './CousinadeFormModal';
import { FormModal } from './Modal';
import { BUTTON, ConfirmButton, ErrorBanner, Field, INPUT, PRIMARY, useAction } from './ui';

/** Commandes réservées aux organisateurs : fiche, statut, suppression. */
export function ManageBlock({ cousinade }: { cousinade: CousinadeDetail }) {
  const navigate = useNavigate();
  const { write, deleteCousinade } = useCousinadeStore();
  const { busy, error, run } = useAction();
  const [modal, setModal] = useState<'edit' | 'cancel' | null>(null);
  const [reason, setReason] = useState('');
  const ready = Boolean(cousinade.start_date && cousinade.end_date && (cousinade.place_name || cousinade.place_address));
  const setStatus = (status: CousinadeStatus) => run(() => write('put', '/status', { status }));

  if (!cousinade.can_manage && !cousinade.can_delete) return null;

  return (
    <div className="card space-y-2 !p-4 text-center" data-testid="cousinade-manage-block">
      <h2 className="text-left font-display text-lg font-semibold text-ink-800">Organisation</h2>
      <ErrorBanner message={error} data-testid="cousinade-manage-error" />
      {cousinade.can_manage && cousinade.status !== 'cancelled' && (
        <>
          <button type="button" className={`${BUTTON} w-full`} onClick={() => setModal('edit')} data-testid="cousinade-edit-button">
            <Pencil className="h-4 w-4" aria-hidden /> Modifier la cousinade
          </button>
          {cousinade.status === 'planning' && (
            <ConfirmButton disabled={!ready || busy} className={`${PRIMARY} w-full`} confirmLabel="Oui, confirmer" onConfirm={() => setStatus('confirmed')} data-testid="cousinade-manage-confirm-button">
              Confirmer la cousinade
            </ConfirmButton>
          )}
          {cousinade.status === 'planning' && !ready && (
            <p className="text-sm text-ink-500" data-testid="cousinade-manage-confirm-hint">Pour confirmer, il faut les dates et le lieu.</p>
          )}
          <button type="button" className={`${BUTTON} w-full`} onClick={() => setModal('cancel')} data-testid="cousinade-cancel-button">
            Annuler la cousinade
          </button>
        </>
      )}
      {cousinade.can_manage && cousinade.status === 'cancelled' && (
        <button type="button" disabled={busy} className={`${PRIMARY} w-full`} onClick={() => setStatus('planning')} data-testid="cousinade-reactivate-button">
          Réactiver la cousinade
        </button>
      )}
      {cousinade.can_delete && (
        <ConfirmButton
          disabled={busy}
          className={`${BUTTON} w-full !text-red-600 dark:!text-red-400`}
          confirmLabel="Supprimer définitivement"
          data-testid="cousinade-delete-button"
          onConfirm={() =>
            run(async () => {
              await deleteCousinade(cousinade.id);
              navigate('/cousinade');
            })
          }
        >
          Supprimer
        </ConfirmButton>
      )}

      {modal === 'edit' && <CousinadeFormModal cousinade={cousinade} onClose={() => setModal(null)} />}
      {modal === 'cancel' && (
        <FormModal
          title="Annuler la cousinade ?"
          testId="cousinade-cancel-form"
          submitLabel="Oui, annuler"
          onClose={() => setModal(null)}
          onSubmit={() => write('put', '/status', { status: 'cancelled', ...(reason.trim() ? { cancel_reason: reason.trim() } : {}) })}
        >
          <p className="text-left text-sm text-ink-600">Tout le monde verra qu'elle est annulée. Les comptes restent ouverts.</p>
          <Field label="Raison (facultatif)">
            <textarea rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className={INPUT} data-testid="cousinade-cancel-form-reason-input" />
          </Field>
        </FormModal>
      )}
    </div>
  );
}

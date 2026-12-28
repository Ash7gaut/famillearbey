import { useState } from 'react';
import { useAuthStore } from '../../stores/authStore';
import { useCousinadeStore } from '../../stores/cousinadeStore';
import type { Answer, Attendee } from '../../types/cousinade';
import { attendeeName, isMine } from '../../lib/cousinadeUtils';
import { FormModal } from './Modal';
import { ANSWER_LABELS, ConfirmButton, ErrorBanner, Field, INPUT, Segmented, Stepper, useAction } from './ui';

const ANSWERS: Answer[] = ['yes', 'maybe', 'no'];
const SHARES = [
  { value: '0', label: 'Aucune' },
  { value: '0.5', label: 'Demie' },
  { value: '1', label: 'Entière' },
];

/** Détail de la réponse d'une personne : présence, enfant, régime, nuits, note. */
export function AttendeeModal({ attendee, onClose }: { attendee: Attendee; onClose: () => void }) {
  const write = useCousinadeStore((s) => s.write);
  const removal = useAction();
  const selfId = useAuthStore((s) => s.member?.id);
  const canManage = useCousinadeStore((s) => s.detail?.can_manage);
  // Retrait : la personne, qui a répondu pour elle, ou un organisateur.
  const canRemove = canManage || isMine(attendee, selfId);
  const [status, setStatus] = useState<Answer>(attendee.status);
  const [isChild, setIsChild] = useState(attendee.is_child);
  const [diet, setDiet] = useState(attendee.diet ?? '');
  const [nights, setNights] = useState(attendee.nights);
  const [note, setNote] = useState(attendee.note ?? '');
  const [share, setShare] = useState(String(attendee.share));

  return (
    <FormModal
      title={attendeeName(attendee)}
      testId="cousinade-attendee-form"
      onClose={onClose}
      onSubmit={() =>
        write('put', '/attendees', {
          attendees: [
            {
              id: attendee.id,
              ...(attendee.member ? { member_id: attendee.member.id } : { guest_name: attendee.guest_name }),
              status,
              is_child: isChild,
              diet: diet.trim() || null,
              nights,
              note: note.trim() || null,
              share: Number(share),
            },
          ],
        })
      }
    >
      <Segmented value={status} options={ANSWERS.map((v) => ({ value: v, label: ANSWER_LABELS[v] }))} onChange={setStatus} label="Présence" data-testid="cousinade-attendee-form-status" />
      <label className="flex min-h-[44px] items-center gap-3 text-sm text-ink-700">
        <input type="checkbox" checked={isChild} onChange={(e) => setIsChild(e.target.checked)} className="h-5 w-5 accent-warm-600" data-testid="cousinade-attendee-form-child-input" />
        C'est un enfant
      </label>
      <div className="space-y-1">
        <span className="text-sm font-medium text-ink-600">Part des frais</span>
        <Segmented value={share} options={SHARES} onChange={setShare} label="Part des frais" data-testid="cousinade-attendee-form-share" />
      </div>
      <Field label="Régime ou allergie">
        <input type="text" value={diet} maxLength={200} onChange={(e) => setDiet(e.target.value)} placeholder="Ex : végétarien, sans gluten" className={INPUT} data-testid="cousinade-attendee-form-diet-input" />
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium text-ink-600">Nuits sur place</span>
        <Stepper value={nights} min={0} max={30} onChange={setNights} label="nuits" data-testid="cousinade-attendee-form-nights" />
      </div>
      <Field label="Note">
        <textarea rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex : on arrive vers 15 h" className={INPUT} data-testid="cousinade-attendee-form-note-input" />
      </Field>
      <ErrorBanner message={removal.error} data-testid="cousinade-attendee-form-delete-error" />
      {canRemove && <ConfirmButton
        disabled={removal.busy}
        confirmLabel="Retirer de la liste ?"
        data-testid="cousinade-attendee-form-delete-button"
        onConfirm={async () => {
          if (await removal.run(() => write('delete', `/attendees/${attendee.id}`))) onClose();
        }}
      >
        Retirer cette réponse
      </ConfirmButton>}
    </FormModal>
  );
}

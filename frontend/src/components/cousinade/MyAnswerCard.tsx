import { useState } from 'react';
import { SlidersHorizontal, UserPlus } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { useCousinadeStore } from '../../stores/cousinadeStore';
import type { Answer, CousinadeDetail } from '../../types/cousinade';
import { formatDay } from '../../lib/cousinadeUtils';
import { AttendeeModal } from './AttendeeModal';
import { AddRelativesModal } from './AddRelativesModal';
import { ANSWER_SELECTED, BUTTON, ErrorBanner, useAction } from './ui';

const CHOICES: { value: Answer; label: string }[] = [
  { value: 'yes', label: 'Je viens' },
  { value: 'maybe', label: 'Peut-être' },
  { value: 'no', label: 'Je ne viens pas' },
];

/** Ma réponse en un appui, puis mes proches. */
export function MyAnswerCard({ cousinade }: { cousinade: CousinadeDetail }) {
  const self = useAuthStore((s) => s.member);
  const write = useCousinadeStore((s) => s.write);
  const { busy, error, run } = useAction();
  const [modal, setModal] = useState<'details' | 'relatives' | null>(null);

  const mine = cousinade.attendees.find((a) => a.member?.id === self?.id);
  const closed = cousinade.phase === 'cancelled' || (cousinade.phase === 'past' && !cousinade.can_manage);

  function answer(status: Answer) {
    if (!self) return;
    const current = mine
      ? { id: mine.id, is_child: mine.is_child, diet: mine.diet, nights: mine.nights, note: mine.note }
      : {};
    void run(() => write('put', '/attendees', { attendees: [{ ...current, member_id: self.id, status }] }));
  }

  return (
    <div className="card space-y-3 !p-4" data-testid="cousinade-answer-card">
      <div>
        <h2 className="font-display text-lg font-semibold text-ink-800">{closed ? 'Ta réponse' : 'Tu viens ?'}</h2>
        {cousinade.rsvp_deadline && !closed && (
          <p className="text-sm text-ink-500" data-testid="cousinade-answer-deadline">
            Réponds avant le {formatDay(cousinade.rsvp_deadline, { day: 'numeric', month: 'long' })}
          </p>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Ma réponse">
        {CHOICES.map((c) => (
          <button
            key={c.value}
            type="button"
            role="radio"
            aria-checked={mine?.status === c.value}
            disabled={busy || closed}
            onClick={() => answer(c.value)}
            data-testid={`cousinade-answer-${c.value}-button`}
            className={`focus-ring min-h-[56px] rounded-xl border-2 px-1 text-sm font-semibold leading-tight disabled:opacity-60 ${
              mine?.status === c.value ? ANSWER_SELECTED[c.value] : 'border-cream-400 bg-cream-50 text-ink-700'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>
      <ErrorBanner message={error} data-testid="cousinade-answer-error" />
      {!closed && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <button type="button" className={`${BUTTON} sm:flex-1`} onClick={() => setModal('relatives')} data-testid="cousinade-add-relatives-button">
            <UserPlus className="h-4 w-4" aria-hidden /> Ajouter mes proches
          </button>
          {mine?.can_edit && (
            <button type="button" className={`${BUTTON} sm:flex-1`} onClick={() => setModal('details')} data-testid="cousinade-my-details-button">
              <SlidersHorizontal className="h-4 w-4" aria-hidden /> Régime, nuits, note
            </button>
          )}
        </div>
      )}
      {modal === 'details' && mine && <AttendeeModal attendee={mine} onClose={() => setModal(null)} />}
      {modal === 'relatives' && <AddRelativesModal cousinade={cousinade} onClose={() => setModal(null)} />}
    </div>
  );
}

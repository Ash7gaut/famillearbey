import { useAuthStore } from '../../stores/authStore';
import type { CousinadeDetail } from '../../types/cousinade';
import { attendeeName, isMine } from '../../lib/cousinadeUtils';
import { BUTTON, INPUT } from './ui';

/**
 * Placer quelqu'un (voiture, couchage) : un bouton pour moi et mes proches ;
 * les organisateurs ont en plus une liste de tous les autres.
 */
export function AttendeeAdder({
  cousinade,
  excludedIds,
  selfLabel,
  onAdd,
  disabled,
  testId,
}: {
  cousinade: CousinadeDetail;
  excludedIds: Set<string>;
  selfLabel: string;
  onAdd: (attendeeId: string) => void;
  disabled?: boolean;
  testId: string;
}) {
  const selfId = useAuthStore((s) => s.member?.id);
  const free = cousinade.attendees.filter((a) => a.status !== 'no' && !excludedIds.has(a.id));
  const mine = free.filter((a) => isMine(a, selfId));
  const others = cousinade.can_manage ? free.filter((a) => !isMine(a, selfId)) : [];

  return (
    <div className="flex flex-wrap gap-2">
      {mine.map((a) => (
        <button key={a.id} type="button" disabled={disabled} onClick={() => onAdd(a.id)} data-testid={`${testId}-add-${a.id}`} className={BUTTON}>
          {a.member?.id === selfId ? selfLabel : `+ ${attendeeName(a)}`}
        </button>
      ))}
      {others.length > 0 && (
        <select value="" disabled={disabled} onChange={(e) => e.target.value && onAdd(e.target.value)} aria-label="Ajouter une autre personne" className={INPUT} data-testid={`${testId}-add-select`}>
          <option value="">Ajouter quelqu'un…</option>
          {others.map((a) => (
            <option key={a.id} value={a.id}>{attendeeName(a)}</option>
          ))}
        </select>
      )}
    </div>
  );
}

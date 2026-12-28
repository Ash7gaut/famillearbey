import { X } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import type { CousinadeDetail } from '../../types/cousinade';
import { attendeeName, isMine } from '../../lib/cousinadeUtils';

/** Passagers d'une voiture ou dormeurs d'un couchage, avec retrait. */
export function OccupantList({
  cousinade,
  ids,
  canRemoveAll,
  readOnly,
  onRemove,
  disabled,
  testId,
}: {
  cousinade: CousinadeDetail;
  ids: string[];
  canRemoveAll: boolean;
  readOnly: boolean;
  onRemove: (attendeeId: string) => void;
  disabled?: boolean;
  testId: string;
}) {
  const selfId = useAuthStore((s) => s.member?.id);
  const people = cousinade.attendees.filter((a) => ids.includes(a.id));
  if (people.length === 0) return null;

  return (
    <ul className="flex flex-wrap gap-2" data-testid={`${testId}-list`}>
      {people.map((a) => (
        <li key={a.id} className="flex min-h-[44px] items-center gap-1 rounded-full bg-cream-200 pl-3 pr-1 text-sm text-ink-800" data-testid={`${testId}-${a.id}`}>
          <span className="pr-2">{attendeeName(a)}</span>
          {!readOnly && (canRemoveAll || isMine(a, selfId)) && (
            <button type="button" disabled={disabled} onClick={() => onRemove(a.id)} aria-label={`Retirer ${attendeeName(a)}`} data-testid={`${testId}-remove-${a.id}`} className="focus-ring flex h-11 w-11 items-center justify-center rounded-full text-ink-500">
              <X className="h-4 w-4" aria-hidden />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

import { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { useCousinadeStore } from '../../stores/cousinadeStore';
import { useFamilyStore } from '../../stores/familyStore';
import { getMemberAge, memberFullName } from '../profile/memberUtils';
import type { FamilyMember } from '../../types';
import type { Answer, CousinadeDetail } from '../../types/cousinade';
import { FormModal } from './Modal';
import { PersonPicker } from './PersonPicker';
import { ANSWER_LABELS, BUTTON, INPUT, Segmented } from './ui';

const ANSWERS: Answer[] = ['yes', 'maybe', 'no'];
const isMinor = (m: FamilyMember) => Boolean(m.birth_date) && getMemberAge(m.birth_date!) < 18;

/** Répondre pour le conjoint, les enfants, un autre membre ou un invité. */
export function AddRelativesModal({ cousinade, onClose }: { cousinade: CousinadeDetail; onClose: () => void }) {
  const self = useAuthStore((s) => s.member);
  const write = useCousinadeStore((s) => s.write);
  const { members, relationships, fetchTreeData } = useFamilyStore();
  const mine = cousinade.attendees.find((a) => a.member?.id === self?.id);

  const [status, setStatus] = useState<Answer>(mine?.status ?? 'yes');
  const [ids, setIds] = useState<string[]>([]);
  // Cases « enfant » modifiées à la main (sinon déduites de la date de naissance).
  const [childOverride, setChildOverride] = useState<Record<string, boolean>>({});
  const [guests, setGuests] = useState<{ key: number; name: string; is_child: boolean }[]>([]);
  const [guestName, setGuestName] = useState('');
  const [guestChild, setGuestChild] = useState(false);

  useEffect(() => {
    void fetchTreeData();
  }, [fetchTreeData]);

  const answered = new Set(cousinade.attendees.flatMap((a) => (a.member ? [a.member.id] : [])));
  const available = members.filter((m) => m.is_alive && m.id !== self?.id && !answered.has(m.id));

  const closeIds = new Set<string>();
  for (const r of relationships) {
    if (r.relationship_type === 'spouse') {
      if (r.member_id === self?.id) closeIds.add(r.related_member_id);
      if (r.related_member_id === self?.id) closeIds.add(r.member_id);
    }
    if (r.relationship_type === 'parent' && r.member_id === self?.id) closeIds.add(r.related_member_id);
  }
  const suggestions = available.filter((m) => closeIds.has(m.id));
  const others = available.filter((m) => !closeIds.has(m.id));
  const chosen = available.filter((m) => ids.includes(m.id));

  const toggle = (id: string) => setIds((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  const isChild = (m: FamilyMember) => childOverride[m.id] ?? isMinor(m);

  function addGuest() {
    if (!guestName.trim()) return;
    setGuests((list) => [...list, { key: Date.now(), name: guestName.trim(), is_child: guestChild }]);
    setGuestName('');
    setGuestChild(false);
  }

  async function submit() {
    // Un nom encore dans le champ est pris en compte.
    const allGuests = guestName.trim() ? [...guests, { name: guestName.trim(), is_child: guestChild }] : guests;
    const attendees = [
      ...chosen.map((m) => ({ member_id: m.id, status, is_child: isChild(m) })),
      ...allGuests.map((g) => ({ guest_name: g.name, status, is_child: g.is_child })),
    ];
    if (attendees.length === 0) throw new Error('Choisis au moins une personne.');
    await write('put', '/attendees', { attendees });
  }

  return (
    <FormModal title="Ajouter mes proches" testId="cousinade-relatives" submitLabel="Ajouter" onSubmit={submit} onClose={onClose}>
      <Segmented value={status} options={ANSWERS.map((v) => ({ value: v, label: ANSWER_LABELS[v] }))} onChange={setStatus} label="Leur réponse" data-testid="cousinade-relatives-status" />

      {suggestions.length > 0 && (
        <fieldset data-testid="cousinade-relatives-suggestions">
          <legend className="mb-1 text-sm font-medium text-ink-600">Ta famille proche</legend>
          {suggestions.map((m) => (
            <label key={m.id} className="flex min-h-[44px] items-center gap-3 text-base text-ink-800">
              <input type="checkbox" checked={ids.includes(m.id)} onChange={() => toggle(m.id)} className="h-5 w-5 accent-warm-600" data-testid={`cousinade-relatives-suggestion-${m.id}`} />
              {memberFullName(m)}
            </label>
          ))}
        </fieldset>
      )}

      <div className="space-y-1">
        <p className="text-sm font-medium text-ink-600">Quelqu'un d'autre de la famille</p>
        <PersonPicker members={others} selectedIds={ids} onToggle={toggle} data-testid="cousinade-relatives-picker" />
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium text-ink-600">Un invité qui n'est pas dans l'arbre</p>
        <div className="flex gap-2">
          <input type="text" value={guestName} maxLength={100} onChange={(e) => setGuestName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addGuest(); } }} placeholder="Prénom et nom" aria-label="Nom de l'invité" className={INPUT} data-testid="cousinade-relatives-guest-input" />
          <button type="button" onClick={addGuest} className={BUTTON} aria-label="Ajouter l'invité" data-testid="cousinade-relatives-guest-add-button">
            <Plus className="h-4 w-4" aria-hidden />
          </button>
        </div>
        <label className="flex min-h-[44px] items-center gap-3 text-sm text-ink-700">
          <input type="checkbox" checked={guestChild} onChange={(e) => setGuestChild(e.target.checked)} className="h-5 w-5 accent-warm-600" data-testid="cousinade-relatives-guest-child-input" />
          Cet invité est un enfant
        </label>
      </div>

      {(chosen.length > 0 || guests.length > 0) && (
        <div data-testid="cousinade-relatives-selection">
          <p className="mb-1 text-sm font-medium text-ink-600">À ajouter</p>
          <ul className="divide-y divide-cream-300/60 rounded-xl border border-cream-300 px-3">
            {chosen.map((m) => (
              <li key={m.id} className="flex min-h-[48px] items-center justify-between gap-2" data-testid={`cousinade-relatives-selected-${m.id}`}>
                <span className="min-w-0 break-words text-sm text-ink-800">{memberFullName(m)}</span>
                <label className="flex min-h-[44px] shrink-0 items-center gap-2 text-sm text-ink-600">
                  <input type="checkbox" checked={isChild(m)} onChange={(e) => setChildOverride((o) => ({ ...o, [m.id]: e.target.checked }))} className="h-5 w-5 accent-warm-600" data-testid={`cousinade-relatives-child-${m.id}`} />
                  Enfant
                </label>
              </li>
            ))}
            {guests.map((g) => (
              <li key={g.key} className="flex min-h-[48px] items-center justify-between gap-2" data-testid={`cousinade-relatives-guest-${g.key}`}>
                <span className="min-w-0 break-words text-sm text-ink-800">{g.name} · invité{g.is_child ? ' (enfant)' : ''}</span>
                <button type="button" onClick={() => setGuests((list) => list.filter((x) => x.key !== g.key))} aria-label={`Retirer ${g.name}`} className="focus-ring flex h-11 w-11 shrink-0 items-center justify-center text-ink-500" data-testid={`cousinade-relatives-guest-remove-${g.key}`}>
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </FormModal>
  );
}

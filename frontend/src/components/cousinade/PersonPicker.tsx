import { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { MemberAvatar } from '../profile/MemberAvatar';
import { memberFullName, sortMembersByName } from '../profile/memberUtils';
import type { FamilyMember } from '../../types';
import { INPUT } from './ui';

/** Recherche dans l'arbre, résultats affichés dans la page (pas de menu flottant sur mobile). */
export function PersonPicker({
  members,
  selectedIds,
  onToggle,
  'data-testid': testId,
}: {
  members: FamilyMember[];
  selectedIds: string[];
  onToggle: (id: string) => void;
  'data-testid': string;
}) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const results = q ? sortMembersByName(members).filter((m) => memberFullName(m).toLowerCase().includes(q)).slice(0, 8) : [];
  const selected = members.filter((m) => selectedIds.includes(m.id) && !results.some((r) => r.id === m.id));

  return (
    <div className="space-y-2" data-testid={testId}>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
        placeholder="Tape un prénom…"
        aria-label="Rechercher une personne"
        className={INPUT}
        data-testid={`${testId}-search-input`}
      />
      {q && results.length === 0 && (
        <p className="text-sm text-ink-500" data-testid={`${testId}-empty`}>Personne avec ce nom.</p>
      )}
      <ul className="space-y-1" data-testid={`${testId}-list`}>
        {[...selected, ...results].map((m) => {
          const on = selectedIds.includes(m.id);
          return (
            <li key={m.id}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => onToggle(m.id)}
                data-testid={`${testId}-option-${m.id}`}
                className={`focus-ring flex min-h-[44px] w-full items-center gap-2 rounded-xl border px-3 py-1.5 text-left text-sm text-ink-800 ${
                  on ? 'border-warm-400 bg-warm-50' : 'border-cream-300'
                }`}
              >
                <MemberAvatar member={m} size="md" data-testid="cousinade-avatar" />
                <span className="min-w-0 flex-1 break-words">{memberFullName(m)}</span>
                {on ? <Check className="h-5 w-5 text-warm-700" aria-hidden /> : <Plus className="h-5 w-5 text-ink-400" aria-hidden />}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

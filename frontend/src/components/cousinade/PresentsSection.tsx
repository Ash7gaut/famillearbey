import { useEffect, useState } from 'react';
import { Pencil, Share2 } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { useCousinadeStore } from '../../stores/cousinadeStore';
import { useFamilyStore } from '../../stores/familyStore';
import { memberFullName, sortMembersByName } from '../profile/memberUtils';
import type { Answer, Attendee, CousinadeDetail } from '../../types/cousinade';
import { attendeeName, cousinadeUrl, formatDay, isMine, plural, shareText } from '../../lib/cousinadeUtils';
import { AttendeeModal } from './AttendeeModal';
import { MyAnswerCard } from './MyAnswerCard';
import { EmptyState, ErrorBanner, PRIMARY, SectionHeader, useAction } from './ui';

const GROUPS: { status: Answer; title: string }[] = [
  { status: 'yes', title: 'Présents' },
  { status: 'maybe', title: 'Peut-être' },
  { status: 'no', title: 'Absents' },
];

export function PresentsSection({ cousinade }: { cousinade: CousinadeDetail }) {
  const selfId = useAuthStore((s) => s.member?.id);
  const write = useCousinadeStore((s) => s.write);
  const members = useFamilyStore((s) => s.members);
  const fetchMembers = useFamilyStore((s) => s.fetchMembers);
  const { busy, error, run } = useAction();
  const [editing, setEditing] = useState<Attendee | null>(null);

  useEffect(() => {
    void fetchMembers();
  }, [fetchMembers]);

  const yes = cousinade.attendees.filter((a) => a.status === 'yes');
  const children = yes.filter((a) => a.is_child).length;
  const diets = yes.filter((a) => a.diet);
  const sleepers = yes.filter((a) => a.nights > 0);
  const answered = new Set(cousinade.attendees.flatMap((a) => (a.member ? [a.member.id] : [])));
  const missing = sortMembersByName(members.filter((m) => m.is_alive && !answered.has(m.id)));
  const open = cousinade.phase !== 'cancelled' && cousinade.phase !== 'past';
  const live = cousinade.phase === 'live';

  function remind() {
    const deadline = cousinade.rsvp_deadline ? ` avant le ${formatDay(cousinade.rsvp_deadline, { day: 'numeric', month: 'long' })}` : '';
    void shareText(cousinade.title, `${cousinade.title} : tu viens ? Réponds${deadline} sur Famille Arbey.`, cousinadeUrl(cousinade.id));
  }

  return (
    <div className="space-y-5" data-testid="cousinade-attendees-section">
      <SectionHeader title="Qui vient ?" />
      <MyAnswerCard cousinade={cousinade} />

      <div className="grid grid-cols-3 gap-2 text-center" data-testid="cousinade-attendees-totals">
        {[
          { key: 'adults', value: yes.length - children, label: 'adultes' },
          { key: 'children', value: children, label: 'enfants' },
          { key: 'maybe', value: cousinade.attendees.filter((a) => a.status === 'maybe').length, label: 'peut-être' },
        ].map((t) => (
          <div key={t.key} className="card !p-3" data-testid={`cousinade-attendees-total-${t.key}`}>
            <p className="font-display text-2xl font-semibold text-ink-800">{t.value}</p>
            <p className="text-sm text-ink-500">{t.label}</p>
          </div>
        ))}
      </div>

      {(diets.length > 0 || sleepers.length > 0) && (
        <div className="card space-y-3 !p-4 text-sm text-ink-700">
          {diets.length > 0 && (
            <div data-testid="cousinade-attendees-diets">
              <p className="font-semibold text-ink-800">Régimes et allergies</p>
              <ul data-testid="cousinade-attendees-diets-list">
                {diets.map((a) => (
                  <li key={a.id} className="break-words" data-testid={`cousinade-diet-${a.id}`}>{attendeeName(a)} : {a.diet}</li>
                ))}
              </ul>
            </div>
          )}
          {sleepers.length > 0 && (
            <div data-testid="cousinade-attendees-nights">
              <p className="font-semibold text-ink-800">Nuits sur place</p>
              <p>
                {plural(sleepers.length, 'personne')} à coucher, {plural(sleepers.reduce((n, a) => n + a.nights, 0), 'nuit')} au total
              </p>
            </div>
          )}
        </div>
      )}

      <ErrorBanner message={error} data-testid="cousinade-attendees-error" />

      {cousinade.attendees.length === 0 && <EmptyState title="Personne n'a encore répondu." text="Sois le premier !" data-testid="cousinade-attendees-empty" />}

      {GROUPS.map(({ status, title }) => {
        const list = cousinade.attendees.filter((a) => a.status === status);
        if (list.length === 0) return null;
        return (
          <div key={status}>
            <h2 className="mb-2 font-display text-lg font-semibold text-ink-800">{title} ({list.length})</h2>
            <ul className="card divide-y divide-cream-300/60 !px-4 !py-1" data-testid={`cousinade-attendees-list-${status}`}>
              {list.map((a) => (
                <li key={a.id} className="space-y-2 py-2" data-testid={`cousinade-attendee-${a.id}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="break-words font-medium text-ink-800">{attendeeName(a)}</p>
                      <p className="break-words text-sm text-ink-500">
                        {[
                          a.is_child && 'Enfant',
                          !a.member && 'Invité',
                          a.nights > 0 && plural(a.nights, 'nuit'),
                          status === 'yes' && a.share === 0.5 && 'demi-part',
                          status === 'yes' && a.share === 0 && 'sans part',
                          a.note,
                          a.responded_by && a.responded_by.id !== a.member?.id && `Ajouté par ${a.responded_by.first_name}`,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                    {a.can_edit && cousinade.phase !== 'cancelled' && (open || cousinade.can_manage) && (
                      <button type="button" onClick={() => setEditing(a)} aria-label={`Modifier ${attendeeName(a)}`} className="focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-500 hover:bg-cream-200" data-testid={`cousinade-attendee-edit-button-${a.id}`}>
                        <Pencil className="h-4 w-4" aria-hidden />
                      </button>
                    )}
                  </div>
                  {live && status === 'yes' && (cousinade.can_manage || isMine(a, selfId)) && (
                    <button
                      type="button"
                      disabled={busy}
                      aria-pressed={Boolean(a.arrived_at)}
                      onClick={() => run(() => write('put', `/attendees/${a.id}/arrival`, { arrived: !a.arrived_at }))}
                      data-testid={`cousinade-arrival-button-${a.id}`}
                      className={`focus-ring min-h-[44px] w-full rounded-xl border-2 text-sm font-semibold ${a.arrived_at ? 'border-arbey-700 bg-arbey-700 text-cream-50' : 'border-cream-400 text-ink-700'}`}
                    >
                      {a.arrived_at ? 'Arrivé ✓' : 'Noter son arrivée'}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        );
      })}

      {missing.length > 0 && open && (
        <div className="card space-y-3 !p-4">
          <p className="font-semibold text-ink-800" data-testid="cousinade-missing-count">Pas encore répondu ({missing.length})</p>
          <button type="button" className={`${PRIMARY} w-full`} onClick={remind} data-testid="cousinade-remind-button">
            <Share2 className="h-4 w-4" aria-hidden /> Relancer la famille
          </button>
          <details>
            <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-medium text-warm-700" data-testid="cousinade-missing-toggle">Voir les noms</summary>
            <ul className="text-sm text-ink-600" data-testid="cousinade-missing-list">
              {missing.map((m) => (
                <li key={m.id} className="py-1" data-testid={`cousinade-missing-${m.id}`}>{memberFullName(m)}</li>
              ))}
            </ul>
          </details>
        </div>
      )}

      {editing && <AttendeeModal attendee={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

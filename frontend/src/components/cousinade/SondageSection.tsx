import { useState } from 'react';
import { Check, Plus, Star } from 'lucide-react';
import { useCousinadeStore } from '../../stores/cousinadeStore';
import type { Answer, CousinadeDetail, PollOption } from '../../types/cousinade';
import { formatDateRange, mapsUrl, personName } from '../../lib/cousinadeUtils';
import { FormModal } from './Modal';
import { ANSWER_SELECTED, BUTTON, ConfirmButton, EmptyState, ErrorBanner, Field, INPUT, PRIMARY, RowActions, SectionHeader, useAction } from './ui';

const VOTE_LABELS: Record<Answer, string> = { yes: 'Oui', maybe: 'Si besoin', no: 'Non' };
const VOTES: Answer[] = ['yes', 'maybe', 'no'];

const count = (o: PollOption, value: Answer) => o.votes.filter((v) => v.value === value).length;
const score = (o: PollOption) => count(o, 'yes') * 2 + count(o, 'maybe');

export function SondageSection({ cousinade }: { cousinade: CousinadeDetail }) {
  const write = useCousinadeStore((s) => s.write);
  const { busy, error, run } = useAction();
  const [adding, setAdding] = useState<'date' | 'place' | null>(null);

  const cancelled = cousinade.phase === 'cancelled';
  const closed = cancelled || (cousinade.phase === 'past' && !cousinade.can_manage);
  const manage = cousinade.can_manage && !cancelled;
  const ready = Boolean(cousinade.start_date && cousinade.end_date && (cousinade.place_name || cousinade.place_address));

  function isChosen(o: PollOption) {
    return o.kind === 'date'
      ? o.start_date === cousinade.start_date && (o.end_date ?? o.start_date) === cousinade.end_date
      : o.place_name === cousinade.place_name && o.place_address === cousinade.place_address;
  }

  function group(kind: 'date' | 'place') {
    const options = cousinade.poll_options.filter((o) => o.kind === kind);
    const best = Math.max(0, ...options.map(score));
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-ink-800">{kind === 'date' ? 'Quand ?' : 'Où ?'}</h2>
          {manage && (
            <button type="button" className={BUTTON} onClick={() => setAdding(kind)} data-testid={`cousinade-poll-add-${kind}-button`}>
              <Plus className="h-4 w-4" aria-hidden /> {kind === 'date' ? 'Une date' : 'Un lieu'}
            </button>
          )}
        </div>
        {options.length === 0 ? (
          <EmptyState
            title={kind === 'date' ? 'Aucune date proposée.' : 'Aucun lieu proposé.'}
            text={manage ? 'Ajoute des propositions, la famille votera.' : "Les organisateurs n'ont rien proposé pour l'instant."}
            data-testid={`cousinade-poll-${kind}-empty`}
          />
        ) : (
          <ul className="space-y-3" data-testid={`cousinade-poll-${kind}-list`}>
            {options.map((o) => {
              const top = best > 0 && score(o) === best;
              const label = o.kind === 'date' ? formatDateRange(o.start_date, o.end_date) : o.place_name || o.place_address;
              return (
                <li key={o.id} className={`card space-y-3 !p-4 ${top ? '!border-arbey-500 ring-1 ring-arbey-500' : ''}`} data-testid={`cousinade-poll-option-${o.id}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="break-words font-semibold text-ink-800 first-letter:uppercase">{label}</p>
                      {o.kind === 'place' && o.place_address && (
                        <a href={mapsUrl(o.place_address)} target="_blank" rel="noreferrer" className="focus-ring inline-block min-h-[44px] break-words py-2.5 text-sm text-warm-700 underline" data-testid={`cousinade-poll-map-link-${o.id}`}>
                          {o.place_address}
                        </a>
                      )}
                      <div className="mt-1 flex flex-wrap gap-2">
                        {top && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-arbey-100 px-2 py-0.5 text-xs font-semibold text-arbey-800" data-testid={`cousinade-poll-best-badge-${o.id}`}>
                            <Star className="h-3 w-3" aria-hidden /> Préférée
                          </span>
                        )}
                        {isChosen(o) && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-warm-100 px-2 py-0.5 text-xs font-semibold text-warm-800" data-testid={`cousinade-poll-chosen-badge-${o.id}`}>
                            <Check className="h-3 w-3" aria-hidden /> Retenue
                          </span>
                        )}
                      </div>
                    </div>
                    {manage && (
                      <RowActions testId="cousinade-poll" id={o.id} disabled={busy} onDelete={() => run(() => write('delete', `/poll-options/${o.id}`))} />
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {VOTES.map((value) => (
                      <button
                        key={value}
                        type="button"
                        disabled={busy || closed}
                        aria-pressed={o.my_vote === value}
                        onClick={() => run(() => write('put', `/poll-options/${o.id}/vote`, { value: o.my_vote === value ? null : value }))}
                        data-testid={`cousinade-poll-vote-${value}-${o.id}`}
                        className={`focus-ring min-h-[52px] rounded-xl border-2 px-1 text-sm font-semibold disabled:opacity-60 ${
                          o.my_vote === value ? ANSWER_SELECTED[value] : 'border-cream-400 bg-cream-50 text-ink-700'
                        }`}
                      >
                        {VOTE_LABELS[value]}
                        <span className="block text-base" data-testid={`cousinade-poll-count-${value}-${o.id}`}>{count(o, value)}</span>
                      </button>
                    ))}
                  </div>

                  {o.votes.length > 0 && (
                    <details className="text-sm text-ink-600" data-testid={`cousinade-poll-voters-${o.id}`}>
                      <summary className="flex min-h-[44px] cursor-pointer items-center" data-testid={`cousinade-poll-voters-toggle-${o.id}`}>
                        Qui a voté quoi ?
                      </summary>
                      {VOTES.filter((v) => count(o, v) > 0).map((v) => (
                        <p key={v}>
                          <span className="font-semibold">{VOTE_LABELS[v]} :</span>{' '}
                          {o.votes.filter((x) => x.value === v).map((x) => personName(x.member)).join(', ')}
                        </p>
                      ))}
                    </details>
                  )}

                  {manage && !isChosen(o) && (
                    <button type="button" disabled={busy} className={`${BUTTON} w-full`} onClick={() => run(() => write('post', `/poll-options/${o.id}/choose`))} data-testid={`cousinade-poll-choose-button-${o.id}`}>
                      <Check className="h-4 w-4" aria-hidden /> Retenir
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="cousinade-poll-section">
      <SectionHeader title="Sondage" subtitle="Touche ta réponse sous chaque proposition. Touche-la à nouveau pour la retirer." />
      <ErrorBanner message={error} data-testid="cousinade-poll-error" />
      {group('date')}
      {group('place')}

      {manage && cousinade.status === 'planning' && (
        <div className="card space-y-2 text-center" data-testid="cousinade-poll-confirm-block">
          <p className="text-sm text-ink-600">
            {ready ? 'La date et le lieu sont choisis. Tu peux confirmer la cousinade.' : 'Retiens une date et un lieu (ou complète la fiche) pour pouvoir confirmer.'}
          </p>
          <ConfirmButton
            disabled={!ready || busy}
            className={`${PRIMARY} w-full`}
            confirmLabel="Oui, confirmer"
            onConfirm={() => run(() => write('put', '/status', { status: 'confirmed' }))}
            data-testid="cousinade-confirm-button"
          >
            Confirmer la cousinade
          </ConfirmButton>
        </div>
      )}

      {adding && <PollOptionModal kind={adding} onClose={() => setAdding(null)} />}
    </div>
  );
}

function PollOptionModal({ kind, onClose }: { kind: 'date' | 'place'; onClose: () => void }) {
  const write = useCousinadeStore((s) => s.write);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');

  async function submit() {
    if (kind === 'date') {
      if (!start) throw new Error('Choisis une date.');
      if (end && end < start) throw new Error('La date de fin est avant la date de début.');
      await write('post', '/poll-options', { kind, start_date: start, end_date: end || start });
    } else {
      if (!name.trim()) throw new Error('Indique le nom du lieu.');
      await write('post', '/poll-options', { kind, place_name: name.trim(), ...(address.trim() ? { place_address: address.trim() } : {}) });
    }
  }

  return (
    <FormModal title={kind === 'date' ? 'Proposer une date' : 'Proposer un lieu'} testId="cousinade-poll-form" submitLabel="Proposer" onSubmit={submit} onClose={onClose}>
      {kind === 'date' ? (
        <>
          <Field label="Début">
            <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className={INPUT} data-testid="cousinade-poll-form-start-input" />
          </Field>
          <Field label="Fin (si plusieurs jours)">
            <input type="date" value={end} min={start || undefined} onChange={(e) => setEnd(e.target.value)} className={INPUT} data-testid="cousinade-poll-form-end-input" />
          </Field>
        </>
      ) : (
        <>
          <Field label="Nom du lieu">
            <input type="text" value={name} maxLength={150} onChange={(e) => setName(e.target.value)} className={INPUT} data-testid="cousinade-poll-form-name-input" />
          </Field>
          <Field label="Adresse (facultatif)">
            <input type="text" value={address} maxLength={300} onChange={(e) => setAddress(e.target.value)} className={INPUT} data-testid="cousinade-poll-form-address-input" />
          </Field>
        </>
      )}
    </FormModal>
  );
}

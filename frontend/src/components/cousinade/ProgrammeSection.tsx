import { useState } from 'react';
import { MapPin, Plus } from 'lucide-react';
import { useCousinadeStore } from '../../stores/cousinadeStore';
import type { CousinadeDetail, ProgramEntry } from '../../types/cousinade';
import { formatDay, formatTime, todayIso } from '../../lib/cousinadeUtils';
import { FormModal } from './Modal';
import { EmptyState, ErrorBanner, Field, INPUT, PRIMARY, RowActions, SectionHeader, useAction } from './ui';

export function sortProgram(program: ProgramEntry[]): ProgramEntry[] {
  return [...program].sort((a, b) => a.day.localeCompare(b.day) || a.start_time.localeCompare(b.start_time));
}

export function ProgrammeSection({ cousinade }: { cousinade: CousinadeDetail }) {
  const write = useCousinadeStore((s) => s.write);
  const { busy, error, run } = useAction();
  const [editing, setEditing] = useState<ProgramEntry | null | undefined>(undefined);
  const manage = cousinade.can_manage && cousinade.phase !== 'cancelled';
  const program = sortProgram(cousinade.program);
  const days = [...new Set(program.map((p) => p.day))];

  return (
    <div className="space-y-4" data-testid="cousinade-program-section">
      <SectionHeader title="Programme">
        {manage && (
          <button type="button" className={PRIMARY} onClick={() => setEditing(null)} data-testid="cousinade-program-add-button">
            <Plus className="h-4 w-4" aria-hidden /> Ajouter
          </button>
        )}
      </SectionHeader>
      <ErrorBanner message={error} data-testid="cousinade-program-error" />
      {program.length === 0 && (
        <EmptyState title="Pas encore de programme." text={manage ? 'Ajoute le repas, les jeux, la photo de famille…' : 'Les organisateurs le préparent.'} data-testid="cousinade-program-empty" />
      )}
      <div className="space-y-4" data-testid="cousinade-program-list">
        {days.map((day) => (
          <div key={day}>
            <h2 className="mb-2 font-display text-lg font-semibold text-ink-800 first-letter:uppercase">{formatDay(day)}</h2>
            <ul className="space-y-2" data-testid={`cousinade-program-day-${day}`}>
              {program.filter((p) => p.day === day).map((entry) => (
                <li key={entry.id} className="card flex items-start gap-3 !p-3" data-testid={`cousinade-program-entry-${entry.id}`}>
                  <div className="w-14 shrink-0 text-sm font-semibold text-warm-700">
                    {formatTime(entry.start_time)}
                    {entry.end_time && <span className="block font-normal text-ink-500">{formatTime(entry.end_time)}</span>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="break-words font-medium text-ink-800">{entry.title}</p>
                    {entry.place && (
                      <p className="flex items-start gap-1 text-sm text-ink-500">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                        <span className="break-words">{entry.place}</span>
                      </p>
                    )}
                    {entry.description && <p className="whitespace-pre-line break-words text-sm text-ink-600">{entry.description}</p>}
                  </div>
                  {manage && (
                    <RowActions testId="cousinade-program" id={entry.id} disabled={busy} onEdit={() => setEditing(entry)} onDelete={() => run(() => write('delete', `/program/${entry.id}`))} />
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {editing !== undefined && <ProgramModal cousinade={cousinade} entry={editing} onClose={() => setEditing(undefined)} />}
    </div>
  );
}

function ProgramModal({ cousinade, entry, onClose }: { cousinade: CousinadeDetail; entry: ProgramEntry | null; onClose: () => void }) {
  const write = useCousinadeStore((s) => s.write);
  const [day, setDay] = useState(entry?.day ?? cousinade.start_date ?? todayIso());
  const [start, setStart] = useState(entry?.start_time.slice(0, 5) ?? '');
  const [end, setEnd] = useState(entry?.end_time?.slice(0, 5) ?? '');
  const [title, setTitle] = useState(entry?.title ?? '');
  const [place, setPlace] = useState(entry?.place ?? '');
  const [description, setDescription] = useState(entry?.description ?? '');

  return (
    <FormModal
      title={entry ? 'Modifier le moment' : 'Ajouter au programme'}
      testId="cousinade-program-form"
      onClose={onClose}
      onSubmit={async () => {
        if (!title.trim()) throw new Error('Donne un titre.');
        if (!day || !start) throw new Error('Indique le jour et l’heure de début.');
        const body = { day, start_time: start, end_time: end || null, title: title.trim(), place: place.trim() || null, description: description.trim() || null };
        await (entry ? write('patch', `/program/${entry.id}`, body) : write('post', '/program', body));
      }}
    >
      <Field label="Quoi ?">
        <input type="text" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Ex : déjeuner" className={INPUT} data-testid="cousinade-program-form-title-input" />
      </Field>
      <Field label="Jour">
        <input type="date" value={day} onChange={(e) => setDay(e.target.value)} className={INPUT} data-testid="cousinade-program-form-day-input" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Début">
          <input type="time" value={start} onChange={(e) => setStart(e.target.value)} className={INPUT} data-testid="cousinade-program-form-start-input" />
        </Field>
        <Field label="Fin">
          <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} className={INPUT} data-testid="cousinade-program-form-end-input" />
        </Field>
      </div>
      <Field label="Où ? (facultatif)">
        <input type="text" value={place} maxLength={150} onChange={(e) => setPlace(e.target.value)} className={INPUT} data-testid="cousinade-program-form-place-input" />
      </Field>
      <Field label="Détails (facultatif)">
        <textarea rows={3} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} className={INPUT} data-testid="cousinade-program-form-description-input" />
      </Field>
    </FormModal>
  );
}

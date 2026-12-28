import { useEffect, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { useCousinadeStore } from '../../stores/cousinadeStore';
import { useFamilyStore } from '../../stores/familyStore';
import { memberFullName, sortMembersByName } from '../profile/memberUtils';
import type { CousinadeDetail, Task } from '../../types/cousinade';
import { formatDay, personName, todayIso } from '../../lib/cousinadeUtils';
import { FormModal } from './Modal';
import { BUTTON, EmptyState, ErrorBanner, Field, INPUT, PRIMARY, RowActions, SectionHeader, useAction } from './ui';

export function TachesSection({ cousinade }: { cousinade: CousinadeDetail }) {
  const selfId = useAuthStore((s) => s.member?.id);
  const write = useCousinadeStore((s) => s.write);
  const { busy, error, run } = useAction();
  const [editing, setEditing] = useState<Task | null | undefined>(undefined);
  const readOnly = cousinade.phase === 'cancelled';
  const tasks = [...cousinade.tasks].sort(
    (a, b) => Number(a.done) - Number(b.done) || (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999'),
  );

  return (
    <div className="space-y-4" data-testid="cousinade-tasks-section">
      <SectionHeader title="Qui fait quoi ?">
        {cousinade.can_manage && !readOnly && (
          <button type="button" className={PRIMARY} onClick={() => setEditing(null)} data-testid="cousinade-tasks-add-button">
            <Plus className="h-4 w-4" aria-hidden /> Ajouter
          </button>
        )}
      </SectionHeader>
      <ErrorBanner message={error} data-testid="cousinade-tasks-error" />
      {tasks.length === 0 ? (
        <EmptyState title="Aucune tâche." text="Réserver la salle, commander le pain, prévoir les jeux…" data-testid="cousinade-tasks-empty" />
      ) : (
        <ul className="space-y-3" data-testid="cousinade-tasks-list">
          {tasks.map((task) => (
            <li key={task.id} className="card space-y-2 !p-3" data-testid={`cousinade-task-${task.id}`}>
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={task.done}
                  aria-label={`Fait : ${task.title}`}
                  disabled={busy || readOnly || !task.can_toggle}
                  onClick={() => run(() => write('patch', `/tasks/${task.id}`, { done: !task.done }))}
                  data-testid={`cousinade-task-toggle-${task.id}`}
                  className={`focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 disabled:opacity-50 ${task.done ? 'border-arbey-700 bg-arbey-700 text-cream-50' : 'border-cream-400 text-transparent'}`}
                >
                  <Check className="h-6 w-6" aria-hidden />
                </button>
                <div className="min-w-0 flex-1">
                  <p className={`break-words font-medium ${task.done ? 'text-ink-500 line-through' : 'text-ink-800'}`}>{task.title}</p>
                  <p className="text-sm text-ink-500">
                    {task.assignee ? personName(task.assignee) : 'Personne pour l’instant'}
                    {task.due_date && (
                      <span className={!task.done && task.due_date < todayIso() ? 'font-semibold text-warm-700' : ''}>
                        {' '}· avant le {formatDay(task.due_date, { day: 'numeric', month: 'long' })}
                      </span>
                    )}
                  </p>
                </div>
                {task.can_edit && !readOnly && (
                  <RowActions testId="cousinade-task" id={task.id} disabled={busy} onEdit={() => setEditing(task)} onDelete={() => run(() => write('delete', `/tasks/${task.id}`))} />
                )}
              </div>
              {!task.assignee && !task.done && !readOnly && (
                <button type="button" disabled={busy} className={`${BUTTON} w-full`} onClick={() => run(() => write('patch', `/tasks/${task.id}`, { assignee_id: selfId }))} data-testid={`cousinade-task-take-button-${task.id}`}>
                  Je la prends
                </button>
              )}
              {task.assignee?.id === selfId && !task.done && !readOnly && (
                <button type="button" disabled={busy} className={`${BUTTON} w-full`} onClick={() => run(() => write('patch', `/tasks/${task.id}`, { assignee_id: null }))} data-testid={`cousinade-task-release-button-${task.id}`}>
                  Je ne peux plus m'en charger
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {editing !== undefined && <TaskModal task={editing} onClose={() => setEditing(undefined)} />}
    </div>
  );
}

function TaskModal({ task, onClose }: { task: Task | null; onClose: () => void }) {
  const write = useCousinadeStore((s) => s.write);
  const members = useFamilyStore((s) => s.members);
  const fetchMembers = useFamilyStore((s) => s.fetchMembers);
  const [title, setTitle] = useState(task?.title ?? '');
  const [due, setDue] = useState(task?.due_date ?? '');
  const [assignee, setAssignee] = useState(task?.assignee?.id ?? '');

  useEffect(() => {
    void fetchMembers();
  }, [fetchMembers]);

  return (
    <FormModal
      title={task ? 'Modifier la tâche' : 'Nouvelle tâche'}
      testId="cousinade-task-form"
      onClose={onClose}
      onSubmit={async () => {
        if (!title.trim()) throw new Error('Décris la tâche.');
        const body = { title: title.trim(), due_date: due || null, assignee_id: assignee || null };
        await (task ? write('patch', `/tasks/${task.id}`, body) : write('post', '/tasks', body));
      }}
    >
      <Field label="Que faut-il faire ?">
        <input type="text" value={title} maxLength={150} onChange={(e) => setTitle(e.target.value)} className={INPUT} data-testid="cousinade-task-form-title-input" />
      </Field>
      <Field label="Qui s'en occupe ?">
        <select value={assignee} onChange={(e) => setAssignee(e.target.value)} className={INPUT} data-testid="cousinade-task-form-assignee-input">
          <option value="">Personne pour l'instant</option>
          {sortMembersByName(members.filter((m) => m.is_alive)).map((m) => (
            <option key={m.id} value={m.id}>{memberFullName(m)}</option>
          ))}
        </select>
      </Field>
      <Field label="Avant le (facultatif)">
        <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={INPUT} data-testid="cousinade-task-form-date-input" />
      </Field>
    </FormModal>
  );
}

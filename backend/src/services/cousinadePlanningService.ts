// Organisation : tâches, programme, annonces.
import { supabase } from '../config/supabase.js';
import {
  assertMembersExist,
  check,
  fetchChild,
  forbidden,
  invalid,
  isUuid,
  loadContext,
  optionalDate,
  optionalText,
  optionalTime,
  requiredDate,
  requiredText,
  requireNotCancelled,
  requireOrganizer,
  type Actor,
  type Context,
} from './cousinadeShared.js';

type Input = Record<string, unknown>;

interface TaskRow {
  title: string;
  due_date: string | null;
  assignee_id: string | null;
  done_at: string | null;
}

async function writableContext(cousinadeId: string, actor: Actor): Promise<Context> {
  const ctx = await loadContext(cousinadeId, actor);
  requireNotCancelled(ctx);
  return ctx;
}

async function organizerContext(cousinadeId: string, actor: Actor): Promise<Context> {
  const ctx = await writableContext(cousinadeId, actor);
  requireOrganizer(ctx);
  return ctx;
}

/** Champs fournis d'une tâche (`done` devient `done_at`). */
function parseTask(input: Input): Partial<TaskRow> & { done?: boolean } {
  const task: Partial<TaskRow> & { done?: boolean } = {};
  if (input.title !== undefined) task.title = requiredText(input.title, 'titre', 150);
  if (input.due_date !== undefined) task.due_date = optionalDate(input.due_date, 'échéance');
  if (input.assignee_id !== undefined) {
    const id = input.assignee_id || null;
    if (id !== null && !isUuid(id)) throw invalid('Personne introuvable');
    task.assignee_id = id;
  }
  if (input.done !== undefined) {
    if (typeof input.done !== 'boolean') throw invalid('Valeur invalide');
    task.done = input.done;
  }
  return task;
}

/** En mode `partial` (PATCH), seuls les champs fournis sont validés. */
function parseEntry(input: Input, partial: boolean): Input {
  const parsers: Record<string, (value: unknown) => unknown> = {
    day: (v) => requiredDate(v, 'jour'),
    start_time: (v) => {
      const time = optionalTime(v, 'heure de début');
      if (!time) throw invalid('Heure de début requise');
      return time;
    },
    end_time: (v) => optionalTime(v, 'heure de fin'),
    title: (v) => requiredText(v, 'titre', 120),
    place: (v) => optionalText(v, 'lieu', 150),
    description: (v) => optionalText(v, 'description', 500),
  };
  const out: Input = {};
  for (const [key, parse] of Object.entries(parsers)) {
    if (!partial || input[key] !== undefined) out[key] = parse(input[key]);
  }
  if (Object.keys(out).length === 0) throw invalid('Rien à modifier');
  return out;
}

export const cousinadePlanningService = {
  async addTask(cousinadeId: string, actor: Actor, input: Input): Promise<void> {
    await organizerContext(cousinadeId, actor);
    const { done, ...task } = parseTask({ ...input, title: input.title ?? null });
    await assertMembersExist([task.assignee_id ?? null]);
    check(
      await supabase.from('cousinade_tasks').insert({
        ...task,
        done_at: done ? new Date().toISOString() : null,
        cousinade_id: cousinadeId,
        created_by: actor.id,
      }),
    );
  },

  /**
   * Organisateurs : tout. Les autres : cocher la tâche qui leur est assignée,
   * prendre une tâche libre ou rendre la leur.
   */
  async updateTask(cousinadeId: string, actor: Actor, taskId: string, input: Input): Promise<void> {
    const ctx = await writableContext(cousinadeId, actor);
    const current = await fetchChild<TaskRow>(ctx, 'cousinade_tasks', taskId);
    const { done, ...task } = parseTask(input);

    // Seuls les champs qui changent réellement comptent (le formulaire peut tout renvoyer).
    const patch: Partial<TaskRow> = Object.fromEntries(
      Object.entries(task).filter(([key, value]) => current[key as keyof TaskRow] !== value),
    );
    if (done !== undefined && done !== (current.done_at !== null)) {
      patch.done_at = done ? new Date().toISOString() : null;
    }

    if (!ctx.canManage) {
      const mine = current.assignee_id === actor.id;
      const taking = current.assignee_id === null && patch.assignee_id === actor.id;
      const releasing = mine && patch.assignee_id === null;
      if (patch.title !== undefined || patch.due_date !== undefined) throw forbidden();
      if (patch.assignee_id !== undefined && !taking && !releasing) throw forbidden('Cette tâche ne peut pas être réassignée');
      if (patch.done_at !== undefined && !mine && !taking) throw forbidden('Cette tâche ne t’est pas assignée');
    }
    if (patch.assignee_id) await assertMembersExist([patch.assignee_id]);
    if (Object.keys(patch).length > 0) {
      let query = supabase.from('cousinade_tasks').update(patch).eq('id', taskId);
      // Deux personnes prennent la même tâche libre : la première gagne.
      if (!ctx.canManage && patch.assignee_id === actor.id) query = query.is('assignee_id', null);
      check(await query);
    }
  },

  async removeTask(cousinadeId: string, actor: Actor, taskId: string): Promise<void> {
    const ctx = await organizerContext(cousinadeId, actor);
    await fetchChild(ctx, 'cousinade_tasks', taskId);
    check(await supabase.from('cousinade_tasks').delete().eq('id', taskId));
  },

  async addProgramEntry(cousinadeId: string, actor: Actor, input: Input): Promise<void> {
    await organizerContext(cousinadeId, actor);
    const entry = parseEntry(input, false);
    check(await supabase.from('cousinade_program').insert({ ...entry, cousinade_id: cousinadeId }));
  },

  async updateProgramEntry(cousinadeId: string, actor: Actor, entryId: string, input: Input): Promise<void> {
    const ctx = await organizerContext(cousinadeId, actor);
    await fetchChild(ctx, 'cousinade_program', entryId);
    check(await supabase.from('cousinade_program').update(parseEntry(input, true)).eq('id', entryId));
  },

  async removeProgramEntry(cousinadeId: string, actor: Actor, entryId: string): Promise<void> {
    const ctx = await organizerContext(cousinadeId, actor);
    await fetchChild(ctx, 'cousinade_program', entryId);
    check(await supabase.from('cousinade_program').delete().eq('id', entryId));
  },

  async addAnnouncement(cousinadeId: string, actor: Actor, body: unknown): Promise<void> {
    await organizerContext(cousinadeId, actor);
    check(
      await supabase
        .from('cousinade_announcements')
        .insert({ cousinade_id: cousinadeId, body: requiredText(body, 'annonce', 1000), author_id: actor.id }),
    );
  },

  async removeAnnouncement(cousinadeId: string, actor: Actor, announcementId: string): Promise<void> {
    const ctx = await organizerContext(cousinadeId, actor);
    await fetchChild(ctx, 'cousinade_announcements', announcementId);
    check(await supabase.from('cousinade_announcements').delete().eq('id', announcementId));
  },
};

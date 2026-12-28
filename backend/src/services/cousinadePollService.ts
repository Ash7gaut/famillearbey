// Sondage dates / lieux.
import { supabase } from '../config/supabase.js';
import {
  assertDateRange,
  check,
  fetchChild,
  invalid,
  loadContext,
  oneOf,
  optionalDate,
  optionalText,
  requiredDate,
  requiredText,
  requireNotCancelled,
  requireOpen,
  requireOrganizer,
  type Actor,
} from './cousinadeShared.js';

interface OptionRow {
  id: string;
  kind: 'date' | 'place';
  start_date: string | null;
  end_date: string | null;
  place_name: string | null;
  place_address: string | null;
}

async function organizerContext(cousinadeId: string, actor: Actor) {
  const ctx = await loadContext(cousinadeId, actor);
  requireNotCancelled(ctx);
  requireOrganizer(ctx);
  return ctx;
}

export const cousinadePollService = {
  async addOption(cousinadeId: string, actor: Actor, input: Record<string, unknown>): Promise<void> {
    await organizerContext(cousinadeId, actor);
    const kind = oneOf(input.kind, ['date', 'place'] as const, 'type');
    const option: Record<string, unknown> = { cousinade_id: cousinadeId, kind, created_by: actor.id };
    if (kind === 'date') {
      const start = requiredDate(input.start_date, 'date de début');
      const end = optionalDate(input.end_date, 'date de fin') ?? start;
      assertDateRange(start, end);
      Object.assign(option, { start_date: start, end_date: end });
    } else {
      option.place_name = requiredText(input.place_name, 'lieu', 150);
      option.place_address = optionalText(input.place_address, 'adresse', 300);
    }
    check(await supabase.from('cousinade_poll_options').insert(option));
  },

  async removeOption(cousinadeId: string, actor: Actor, optionId: string): Promise<void> {
    const ctx = await organizerContext(cousinadeId, actor);
    await fetchChild(ctx, 'cousinade_poll_options', optionId);
    check(await supabase.from('cousinade_poll_options').delete().eq('id', optionId));
  },

  /** Mon vote (`null` = retirer). */
  async vote(cousinadeId: string, actor: Actor, optionId: string, value: unknown): Promise<void> {
    const ctx = await loadContext(cousinadeId, actor);
    requireOpen(ctx);
    await fetchChild(ctx, 'cousinade_poll_options', optionId);
    if (value === null) {
      check(await supabase.from('cousinade_poll_votes').delete().eq('option_id', optionId).eq('member_id', actor.id));
      return;
    }
    check(
      await supabase.from('cousinade_poll_votes').upsert(
        { option_id: optionId, member_id: actor.id, value: oneOf(value, ['yes', 'maybe', 'no'] as const, 'vote') },
        { onConflict: 'option_id,member_id' },
      ),
    );
  },

  /** Retient une option : ses dates ou son lieu sont copiés dans la fiche. */
  async choose(cousinadeId: string, actor: Actor, optionId: string): Promise<void> {
    const ctx = await organizerContext(cousinadeId, actor);
    const option = await fetchChild<OptionRow>(ctx, 'cousinade_poll_options', optionId);
    const patch =
      option.kind === 'date'
        ? { start_date: option.start_date, end_date: option.end_date ?? option.start_date }
        : { place_name: option.place_name, place_address: option.place_address };
    check(await supabase.from('cousinades').update(patch).eq('id', cousinadeId));
  },
};

// Dépenses et remboursements (ouverts même si la cousinade est annulée ou passée).
import { supabase } from '../config/supabase.js';
import {
  assertMembersExist,
  check,
  fetchChild,
  forbidden,
  integer,
  invalid,
  isUuid,
  loadContext,
  oneOf,
  optionalText,
  requiredText,
  type Actor,
} from './cousinadeShared.js';

export const cousinadeExpenseService = {
  async add(cousinadeId: string, actor: Actor, input: Record<string, unknown>): Promise<void> {
    await loadContext(cousinadeId, actor);
    const kind = oneOf(input.kind, ['expense', 'reimbursement'] as const, 'type');
    const label =
      kind === 'expense'
        ? requiredText(input.label, 'libellé', 120)
        : (optionalText(input.label, 'libellé', 120) ?? 'Remboursement');
    const amount_cents = integer(input.amount_cents, 'montant (centimes)', 1, 10_000_000);
    const paidBy = input.paid_by || actor.id;
    const paidTo = input.paid_to || null;
    if (!isUuid(paidBy) || (paidTo !== null && !isUuid(paidTo))) throw invalid('Personne introuvable');
    if (kind === 'expense' && paidTo) throw invalid('Une dépense n’a pas de bénéficiaire');
    if (kind === 'reimbursement' && (!paidTo || paidTo === paidBy)) {
      throw invalid('Choisis à qui le remboursement est versé');
    }
    await assertMembersExist([paidBy, paidTo]);
    check(
      await supabase.from('cousinade_expenses').insert({
        cousinade_id: cousinadeId,
        kind,
        label,
        amount_cents,
        paid_by: paidBy,
        paid_to: paidTo,
        created_by: actor.id,
      }),
    );
  },

  async remove(cousinadeId: string, actor: Actor, expenseId: string): Promise<void> {
    const ctx = await loadContext(cousinadeId, actor);
    const expense = await fetchChild<{ created_by: string | null }>(ctx, 'cousinade_expenses', expenseId);
    if (!ctx.canManage && expense.created_by !== actor.id) throw forbidden('Seul son auteur peut supprimer cette ligne');
    check(await supabase.from('cousinade_expenses').delete().eq('id', expenseId));
  },
};

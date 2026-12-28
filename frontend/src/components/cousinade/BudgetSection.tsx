import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { useCousinadeStore } from '../../stores/cousinadeStore';
import { useFamilyStore } from '../../stores/familyStore';
import { memberFullName, sortMembersByName } from '../profile/memberUtils';
import type { CousinadeDetail } from '../../types/cousinade';
import { formatEuros, parseEuros, personName } from '../../lib/cousinadeUtils';
import { FormModal } from './Modal';
import { BUTTON, ConfirmButton, EmptyState, ErrorBanner, Field, INPUT, PRIMARY, RowActions, SectionHeader, useAction } from './ui';

/** Mes virements à faire / à recevoir, en une phrase chacun. */
export function myBalanceLines(cousinade: CousinadeDetail, selfId: string | undefined): string[] {
  return cousinade.budget.transfers.flatMap((t) => {
    if (t.from.id === selfId) return [`Tu dois ${formatEuros(t.amount_cents)} à ${t.to.first_name}`];
    if (t.to.id === selfId) return [`${t.from.first_name} te doit ${formatEuros(t.amount_cents)}`];
    return [];
  });
}

export function BudgetSection({ cousinade }: { cousinade: CousinadeDetail }) {
  const selfId = useAuthStore((s) => s.member?.id);
  const write = useCousinadeStore((s) => s.write);
  const { busy, error, run } = useAction();
  const [adding, setAdding] = useState(false);
  const { budget, expenses } = cousinade;
  const mine = myBalanceLines(cousinade, selfId);

  return (
    <div className="space-y-4" data-testid="cousinade-budget-section">
      <SectionHeader title="Budget">
        <button type="button" className={PRIMARY} onClick={() => setAdding(true)} data-testid="cousinade-budget-add-button">
          <Plus className="h-4 w-4" aria-hidden /> Ajouter une dépense
        </button>
      </SectionHeader>
      <ErrorBanner message={error} data-testid="cousinade-budget-error" />

      <div className="card space-y-1 !p-4">
        <p className="text-sm text-ink-500">Total des dépenses</p>
        <p className="font-display text-3xl font-semibold text-ink-800" data-testid="cousinade-budget-total">{formatEuros(budget.total_cents)}</p>
        <p className="text-sm text-ink-600" data-testid="cousinade-budget-share">
          {budget.total_shares > 0
            ? `${formatEuros(budget.full_share_cents)} par part · ${budget.total_shares.toLocaleString('fr-FR')} ${budget.total_shares >= 2 ? 'parts' : 'part'}`
            : 'Aucune part à partager pour l’instant : il faut des personnes présentes avec une part.'}
        </p>
        {cousinade.phase !== 'cancelled' && (
          <Link to={`/cousinade/${cousinade.id}/presents`} className="focus-ring inline-flex min-h-[44px] items-center text-sm text-warm-700 underline" data-testid="cousinade-budget-shares-link">
            Changer une part dans « Qui vient »
          </Link>
        )}
      </div>

      {budget.total_cents > 0 && (
        <div className="rounded-2xl border border-warm-200 bg-warm-50 p-4 text-lg font-semibold text-warm-800" data-testid="cousinade-budget-my-balance">
          {mine.length > 0 ? mine.map((line) => <p key={line}>{line}</p>) : <p>Tu n'as rien à payer ni à recevoir.</p>}
        </div>
      )}

      {budget.transfers.length > 0 && (
        <div>
          <h2 className="mb-2 font-display text-lg font-semibold text-ink-800">Pour équilibrer</h2>
          <ul className="space-y-3" data-testid="cousinade-budget-transfers-list">
            {budget.transfers.map((t) => {
              const id = `${t.from.id}-${t.to.id}`;
              return (
                <li key={id} className="card space-y-2 !p-4 text-center" data-testid={`cousinade-budget-transfer-${id}`}>
                  <p className="text-ink-800">
                    <span className="font-semibold">{personName(t.from)}</span> doit <span className="font-semibold">{formatEuros(t.amount_cents)}</span> à{' '}
                    <span className="font-semibold">{personName(t.to)}</span>
                  </p>
                  {(t.from.id === selfId || t.to.id === selfId || cousinade.can_manage) && (
                    <ConfirmButton
                      disabled={busy}
                      className={`${BUTTON} w-full`}
                      confirmLabel="Oui, c'est remboursé"
                      data-testid={`cousinade-budget-reimburse-button-${id}`}
                      onConfirm={() =>
                        run(() =>
                          write('post', '/expenses', { kind: 'reimbursement', label: 'Remboursement', amount_cents: t.amount_cents, paid_by: t.from.id, paid_to: t.to.id }),
                        )
                      }
                    >
                      Marquer comme remboursé
                    </ConfirmButton>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {budget.balances.length > 0 && (
        <details className="card !py-2" data-testid="cousinade-budget-balances">
          <summary className="flex min-h-[44px] cursor-pointer items-center font-semibold text-ink-800" data-testid="cousinade-budget-balances-toggle">Détail par personne</summary>
          <ul className="divide-y divide-cream-300/60" data-testid="cousinade-budget-balances-list">
            {budget.balances.map((b) => (
              <li key={b.member.id} className="py-2 text-sm" data-testid={`cousinade-budget-balance-${b.member.id}`}>
                <p className="flex justify-between gap-2 font-medium text-ink-800">
                  <span className="min-w-0 break-words">{personName(b.member)}</span>
                  <span className={`shrink-0 ${b.balance_cents < 0 ? 'text-warm-700' : 'text-arbey-700'}`}>
                    {b.balance_cents > 0 ? '+' : ''}{formatEuros(b.balance_cents)}
                  </span>
                </p>
                <p className="text-ink-500">A payé {formatEuros(b.paid_cents)} · sa part {formatEuros(b.share_cents)}</p>
              </li>
            ))}
          </ul>
        </details>
      )}

      {expenses.length === 0 ? (
        <EmptyState title="Aucune dépense." text="Note ici les courses, la location… les comptes se font tout seuls." data-testid="cousinade-expenses-empty" />
      ) : (
        <div>
          <h2 className="mb-2 font-display text-lg font-semibold text-ink-800">Dépenses et remboursements</h2>
          <ul className="card divide-y divide-cream-300/60 !px-4 !py-1" data-testid="cousinade-expenses-list">
            {expenses.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-2 py-2" data-testid={`cousinade-expense-${e.id}`}>
                <div className="min-w-0">
                  <p className="break-words font-medium text-ink-800">{e.label}</p>
                  <p className="text-sm text-ink-500">
                    <span className="font-semibold text-ink-800">{formatEuros(e.amount_cents)}</span>
                    {e.paid_by && ` · ${e.paid_by.first_name}`}
                    {e.kind === 'reimbursement' && e.paid_to && ` → ${e.paid_to.first_name}`}
                  </p>
                </div>
                {e.can_edit && <RowActions testId="cousinade-expense" id={e.id} disabled={busy} onDelete={() => run(() => write('delete', `/expenses/${e.id}`))} />}
              </li>
            ))}
          </ul>
        </div>
      )}
      {adding && <ExpenseModal onClose={() => setAdding(false)} />}
    </div>
  );
}

function ExpenseModal({ onClose }: { onClose: () => void }) {
  const selfId = useAuthStore((s) => s.member?.id);
  const write = useCousinadeStore((s) => s.write);
  const members = useFamilyStore((s) => s.members);
  const fetchMembers = useFamilyStore((s) => s.fetchMembers);
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');
  const [paidBy, setPaidBy] = useState(selfId ?? '');

  useEffect(() => {
    void fetchMembers();
  }, [fetchMembers]);

  return (
    <FormModal
      title="Ajouter une dépense"
      testId="cousinade-expense-form"
      submitLabel="Ajouter"
      onClose={onClose}
      onSubmit={async () => {
        if (!label.trim()) throw new Error('Indique ce qui a été acheté.');
        const cents = parseEuros(amount);
        if (cents === null) throw new Error('Montant invalide. Exemple : 12,50');
        await write('post', '/expenses', { kind: 'expense', label: label.trim(), amount_cents: cents, ...(paidBy ? { paid_by: paidBy } : {}) });
      }}
    >
      <Field label="Quoi ?">
        <input type="text" value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} placeholder="Ex : courses, location de salle" className={INPUT} data-testid="cousinade-expense-form-label-input" />
      </Field>
      <Field label="Montant en euros">
        <input type="text" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="12,50" className={INPUT} data-testid="cousinade-expense-form-amount-input" />
      </Field>
      <Field label="Payé par">
        <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)} className={INPUT} data-testid="cousinade-expense-form-payer-input">
          {sortMembersByName(members.filter((m) => m.is_alive)).map((m) => (
            <option key={m.id} value={m.id}>{memberFullName(m)}</option>
          ))}
        </select>
      </Field>
    </FormModal>
  );
}

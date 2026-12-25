// Partage des frais d'une cousinade : fonction pure, montants en centimes entiers.

export interface BudgetAttendee {
  status: 'yes' | 'maybe' | 'no';
  is_child: boolean;
  /** 0, 0.5 ou 1 (NUMERIC : peut arriver en chaîne). */
  share: number | string;
  member_id: string | null;
  responded_by: string | null;
}

export interface BudgetExpense {
  kind: 'expense' | 'reimbursement';
  amount_cents: number;
  paid_by: string | null;
  paid_to: string | null;
}

export interface BudgetResult {
  total_cents: number;
  adults: number;
  children: number;
  full_share_cents: number;
  total_shares: number;
  balances: { member_id: string; paid_cents: number; share_cents: number; balance_cents: number }[];
  transfers: { from_id: string; to_id: string; amount_cents: number }[];
}

export function computeBudget(attendees: BudgetAttendee[], expenses: BudgetExpense[]): BudgetResult {
  const present = attendees.filter((a) => a.status === 'yes');
  const adults = present.filter((a) => !a.is_child).length;

  // Poids en demi-parts (part entière = 2) pour rester en entiers.
  const weights = new Map<string, number>();
  let totalWeight = 0;
  for (const a of present) {
    // Un adulte de l'arbre porte sa part ; un enfant ou un invité est porté par celui qui a répondu.
    const bearer = !a.is_child && a.member_id ? a.member_id : (a.responded_by ?? a.member_id);
    const weight = Math.round(Number(a.share) * 2);
    if (!bearer || weight === 0) continue;
    weights.set(bearer, (weights.get(bearer) ?? 0) + weight);
    totalWeight += weight;
  }

  // Les lignes dont le payeur (ou le bénéficiaire) a disparu sont ignorées : la somme des soldes reste nulle.
  const paid = new Map<string, number>();
  const reimbursed = new Map<string, number>();
  const add = (map: Map<string, number>, key: string, value: number) => map.set(key, (map.get(key) ?? 0) + value);
  let total = 0;
  for (const e of expenses) {
    if (!e.paid_by) continue;
    if (e.kind === 'expense') {
      total += e.amount_cents;
      add(paid, e.paid_by, e.amount_cents);
    } else if (e.paid_to) {
      add(reimbursed, e.paid_by, e.amount_cents);
      add(reimbursed, e.paid_to, -e.amount_cents);
    }
  }

  const result: BudgetResult = {
    total_cents: total,
    adults,
    children: present.length - adults,
    full_share_cents: totalWeight ? Math.round((total * 2) / totalWeight) : 0,
    total_shares: totalWeight / 2,
    balances: [],
    transfers: [],
  };
  if (!totalWeight) return result;

  // Plus fort reste : les centimes non répartis vont aux plus grands restes (puis par id).
  const shares = new Map<string, number>();
  const remainders: { id: string; rest: number }[] = [];
  let left = total;
  for (const [id, weight] of weights) {
    const share = Math.floor((total * weight) / totalWeight);
    shares.set(id, share);
    remainders.push({ id, rest: (total * weight) % totalWeight });
    left -= share;
  }
  remainders.sort((a, b) => b.rest - a.rest || a.id.localeCompare(b.id));
  for (let i = 0; i < left; i++) add(shares, remainders[i].id, 1);

  const ids = new Set([...weights.keys(), ...paid.keys(), ...reimbursed.keys()]);
  result.balances = [...ids]
    .map((id) => {
      const paidCents = paid.get(id) ?? 0;
      const shareCents = shares.get(id) ?? 0;
      return {
        member_id: id,
        paid_cents: paidCents,
        share_cents: shareCents,
        balance_cents: paidCents + (reimbursed.get(id) ?? 0) - shareCents,
      };
    })
    .sort((a, b) => b.balance_cents - a.balance_cents || a.member_id.localeCompare(b.member_id));

  // Glouton : le plus gros débiteur rembourse le plus gros créancier.
  const open = result.balances.map((b) => ({ id: b.member_id, amount: b.balance_cents }));
  for (;;) {
    open.sort((a, b) => b.amount - a.amount || a.id.localeCompare(b.id));
    const creditor = open[0];
    const debtor = open[open.length - 1];
    if (!creditor || creditor.amount <= 0 || debtor.amount >= 0) break;
    const amount = Math.min(creditor.amount, -debtor.amount);
    result.transfers.push({ from_id: debtor.id, to_id: creditor.id, amount_cents: amount });
    creditor.amount -= amount;
    debtor.amount += amount;
  }
  return result;
}

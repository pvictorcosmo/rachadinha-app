/**
 * Balances inside a group. Positive = the group owes this person (receives); negative = pays.
 * The sum of all balances is always zero.
 */

export interface LedgerExpense {
  payers: { memberId: number; cents: number }[];
  shares: { memberId: number; cents: number }[];
}

export interface LedgerSettlement {
  fromMemberId: number;
  toMemberId: number;
  cents: number;
}

export interface Transfer {
  fromMemberId: number;
  toMemberId: number;
  cents: number;
}

export function computeBalances(memberIds: number[], expenses: LedgerExpense[], settlements: LedgerSettlement[]): Map<number, number> {
  const balances = new Map<number, number>(memberIds.map((id) => [id, 0]));
  const add = (id: number, cents: number) => balances.set(id, (balances.get(id) ?? 0) + cents);
  for (const e of expenses) {
    for (const p of e.payers) add(p.memberId, p.cents);
    for (const s of e.shares) add(s.memberId, -s.cents);
  }
  for (const s of settlements) {
    add(s.fromMemberId, s.cents);
    add(s.toMemberId, -s.cents);
  }
  return balances;
}

/**
 * "Simplificar dívidas": the fewest transfers that settle everyone, matching the biggest debtor
 * with the biggest creditor each time. Nobody ends up paying or receiving more than their balance.
 */
export function simplifyDebts(balances: Map<number, number>): Transfer[] {
  const creditors = [...balances].filter(([, c]) => c > 0).map(([id, c]) => ({ id, c }));
  const debtors = [...balances].filter(([, c]) => c < 0).map(([id, c]) => ({ id, c: -c }));
  const transfers: Transfer[] = [];
  const byAmount = (a: { id: number; c: number }, b: { id: number; c: number }) => b.c - a.c || a.id - b.id;
  while (creditors.length && debtors.length) {
    creditors.sort(byAmount);
    debtors.sort(byAmount);
    const creditor = creditors[0];
    const debtor = debtors[0];
    const cents = Math.min(creditor.c, debtor.c);
    transfers.push({ fromMemberId: debtor.id, toMemberId: creditor.id, cents });
    creditor.c -= cents;
    debtor.c -= cents;
    if (!creditor.c) creditors.shift();
    if (!debtor.c) debtors.shift();
  }
  return transfers;
}

/**
 * Without simplification: each person pays back whoever paid for them, pair by pair
 * (debts in both directions between the same two people cancel out).
 */
export function directDebts(expenses: LedgerExpense[], settlements: LedgerSettlement[]): Transfer[] {
  const pair = new Map<string, number>(); // "a>b" → cents a owes b (fractional until the end)
  const owe = (from: number, to: number, cents: number) => {
    if (from === to || !cents) return;
    const [a, b, sign] = from < to ? [from, to, 1] : [to, from, -1];
    pair.set(`${a}>${b}`, (pair.get(`${a}>${b}`) ?? 0) + sign * cents);
  };
  for (const e of expenses) {
    const paid = e.payers.reduce((s, p) => s + p.cents, 0);
    if (!paid) continue;
    for (const share of e.shares) for (const payer of e.payers) owe(share.memberId, payer.memberId, (share.cents * payer.cents) / paid);
  }
  for (const s of settlements) owe(s.fromMemberId, s.toMemberId, -s.cents);
  const transfers: Transfer[] = [];
  for (const [key, value] of pair) {
    const cents = Math.round(value);
    if (!cents) continue;
    const [a, b] = key.split('>').map(Number);
    transfers.push(cents > 0 ? { fromMemberId: a, toMemberId: b, cents } : { fromMemberId: b, toMemberId: a, cents: -cents });
  }
  return transfers.sort((x, y) => y.cents - x.cents);
}

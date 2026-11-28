/**
 * How one expense is divided among the people who take part in it.
 *
 * - equal:   everyone in the list pays the same (value is ignored).
 * - exact:   value is the amount in cents each person pays; must add up to the total.
 * - percent: value is basis points (2500 = 25%); must add up to 10000.
 * - shares:  value is a weight (Bruno 2, others 1 → Bruno pays double).
 *
 * Leftover cents from rounding go to the payer when the payer takes part ("ficam com quem pagou"),
 * otherwise to whoever had the largest fractional part. The result always adds up to the total.
 */
export type SplitMode = 'equal' | 'exact' | 'percent' | 'shares';

export const SPLIT_MODES: readonly SplitMode[] = ['equal', 'exact', 'percent', 'shares'];

export interface SplitEntry {
  memberId: number;
  value: number;
}

export interface Share {
  memberId: number;
  cents: number;
}

export type SplitProblem =
  | { code: 'noParticipants' }
  | { code: 'invalidValue'; memberId: number }
  | { code: 'exactMismatch'; differenceCents: number }
  | { code: 'percentMismatch'; differenceBasisPoints: number };

/** Returns what is wrong with a split, or null when it is valid for this total. */
export function validateSplit(amountCents: number, mode: SplitMode, entries: SplitEntry[]): SplitProblem | null {
  if (!entries.length) return { code: 'noParticipants' };
  for (const e of entries) {
    if (!Number.isInteger(e.value) || e.value < 0 || (mode === 'shares' && e.value === 0)) {
      return { code: 'invalidValue', memberId: e.memberId };
    }
  }
  const sum = entries.reduce((s, e) => s + e.value, 0);
  if (mode === 'exact' && sum !== amountCents) return { code: 'exactMismatch', differenceCents: amountCents - sum };
  if (mode === 'percent' && sum !== 10000) return { code: 'percentMismatch', differenceBasisPoints: 10000 - sum };
  return null;
}

/**
 * Splits `amountCents` among the entries. `payerIds` decides who absorbs leftover cents.
 * Throws if the split is invalid — validate first with validateSplit for user-facing errors.
 */
export function computeShares(amountCents: number, mode: SplitMode, entries: SplitEntry[], payerIds: number[] = []): Share[] {
  const problem = validateSplit(amountCents, mode, entries);
  if (problem) throw new Error(`Invalid split: ${problem.code}`);
  if (mode === 'exact') return entries.map((e) => ({ memberId: e.memberId, cents: e.value }));

  const weights = entries.map((e) => (mode === 'equal' ? 1 : e.value));
  const totalWeight = weights.reduce((s, w) => s + w, 0);
  if (totalWeight === 0) throw new Error('Invalid split: zero weight');

  const raw = entries.map((e, i) => {
    const exact = (amountCents * weights[i]) / totalWeight;
    return { memberId: e.memberId, cents: Math.floor(exact), fraction: exact - Math.floor(exact), weight: weights[i] };
  });
  let leftover = amountCents - raw.reduce((s, r) => s + r.cents, 0);

  const payerInSplit = raw.find((r) => payerIds.includes(r.memberId) && r.weight > 0);
  if (payerInSplit) {
    payerInSplit.cents += leftover;
    leftover = 0;
  }
  const order = [...raw].filter((r) => r.weight > 0).sort((a, b) => b.fraction - a.fraction || a.memberId - b.memberId);
  for (let i = 0; leftover > 0; i++, leftover--) order[i % order.length].cents += 1;

  return raw.map(({ memberId, cents }) => ({ memberId, cents }));
}

import { computeBalances, computeShares, directDebts, simplifyDebts, type Share, type Transfer } from '@rachadinha/shared';
import type { Expense, Group, Member, Settlement, User } from '../../domain/entities';
import { notFound } from '../../domain/domain-error';
import { MESSAGES } from '../../domain/messages';
import type { Dependencies } from '../ports/dependencies';

/**
 * Who owes what inside one group, computed from scratch every time (expenses + payments).
 * Nothing about balances is stored, so "todo o grupo" expenses follow the current member list:
 * when someone joins, every such expense is split again including them.
 */
export interface GroupLedger {
  group: Group;
  members: Member[];
  me: Member;
  expenses: (Expense & { shares: Share[] })[];
  settlements: Settlement[];
  balances: Map<number, number>;
  transfers: Transfer[];
  directTransferCount: number;
}

export function sharesOf(expense: Expense, members: Member[]): Share[] {
  const entries = expense.everyone ? members.map((m) => ({ memberId: m.id, value: 1 })) : expense.participants;
  const mode = expense.everyone ? 'equal' : expense.splitMode;
  return computeShares(
    expense.amountCents,
    mode,
    entries,
    expense.payers.map((p) => p.memberId),
  );
}

/** Loads a group the user belongs to. Not a member → same "not found" as a missing group. */
export async function loadLedger(deps: Dependencies, user: User, groupId: number): Promise<GroupLedger> {
  if (user.guestGroupId !== null && user.guestGroupId !== groupId) throw notFound(MESSAGES.groupNotFound, 'group');
  const group = await deps.groups.findById(groupId);
  if (!group) throw notFound(MESSAGES.groupNotFound, 'group');
  const members = await deps.groups.members(groupId);
  const me = members.find((m) => m.userId === user.id);
  if (!me) throw notFound(MESSAGES.groupNotFound, 'group');
  const [rawExpenses, settlements] = await Promise.all([deps.expenses.listByGroup(groupId), deps.settlements.listByGroup(groupId)]);
  const expenses = rawExpenses.map((e) => ({ ...e, shares: sharesOf(e, members) }));
  const ledgerExpenses = expenses.map((e) => ({ payers: e.payers, shares: e.shares }));
  const ledgerSettlements = settlements.map((s) => ({ fromMemberId: s.fromMember, toMemberId: s.toMember, cents: s.cents }));
  const balances = computeBalances(
    members.map((m) => m.id),
    ledgerExpenses,
    ledgerSettlements,
  );
  const direct = directDebts(ledgerExpenses, ledgerSettlements);
  return {
    group,
    members,
    me,
    expenses,
    settlements,
    balances,
    transfers: group.simplifyDebts ? simplifyDebts(balances) : direct,
    directTransferCount: direct.length,
  };
}

/** Effect of one expense on one member: what they paid minus their share. */
export function effectOn(expense: { payers: { memberId: number; cents: number }[]; shares: Share[] }, memberId: number): number {
  const paid = expense.payers.filter((p) => p.memberId === memberId).reduce((s, p) => s + p.cents, 0);
  const owed = expense.shares.filter((s) => s.memberId === memberId).reduce((s, x) => s + x.cents, 0);
  return paid - owed;
}

export function effectsMap(expense: { payers: { memberId: number; cents: number }[]; shares: Share[] }): Record<string, number> {
  const ids = new Set([...expense.payers.map((p) => p.memberId), ...expense.shares.map((s) => s.memberId)]);
  return Object.fromEntries([...ids].map((id) => [String(id), effectOn(expense, id)]));
}

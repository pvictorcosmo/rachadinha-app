import type { BalanceExplanationResponse, ExpenseDraftResponse } from '@rachadinha/shared';
import { invalid } from '../../domain/domain-error';
import type { User } from '../../domain/entities';
import type { Dependencies } from '../ports/dependencies';
import { effectOn, loadLedger } from './ledger.service';

export async function draftExpenseFromText(
  deps: Dependencies,
  user: User,
  groupId: number,
  rawText: string,
): Promise<ExpenseDraftResponse> {
  const { members, me } = await loadLedger(deps, user, groupId);
  const text = rawText.trim();
  if (!text) throw invalid('Descreva a despesa para a IA interpretar.', 'aiExpenseText');
  return deps.aiAssistant.draftExpense(
    text,
    members.map(({ id, name }) => ({ id, name })),
    me.id,
  );
}

export async function explainMemberBalance(
  deps: Dependencies,
  user: User,
  groupId: number,
): Promise<BalanceExplanationResponse> {
  const ledger = await loadLedger(deps, user, groupId);
  const { expenses, settlements, me, balances } = ledger;
  const expenseEffects = expenses.map((expense) => ({
    id: expense.id,
    description: expense.description,
    spentOn: expense.spentOn,
    amountCents: expense.amountCents,
    effectCents: effectOn(expense, me.id),
  }));
  const relevantExpenses = expenseEffects
    .filter((expense) => expense.effectCents !== 0)
    .sort((a, b) => b.spentOn.localeCompare(a.spentOn) || b.id - a.id);
  const expenseEffectCents = expenseEffects.reduce((total, expense) => total + expense.effectCents, 0);
  const paymentsMadeCents = settlements
    .filter((settlement) => settlement.fromMember === me.id)
    .reduce((total, settlement) => total + settlement.cents, 0);
  const paymentsReceivedCents = settlements
    .filter((settlement) => settlement.toMember === me.id)
    .reduce((total, settlement) => total + settlement.cents, 0);
  const balanceCents = balances.get(me.id) ?? 0;
  const explanation = await deps.aiAssistant.explainBalance({
    balanceCents,
    expenseEffectCents,
    paymentsMadeCents,
    paymentsReceivedCents,
    expenses: relevantExpenses.slice(0, 60).map(({ description, spentOn, amountCents, effectCents }) => ({
      description,
      spentOn,
      amountCents,
      effectCents,
    })),
  });

  return {
    balanceCents,
    explanation,
    expenses: relevantExpenses.slice(0, 60),
    totals: { expenseEffectCents, paymentsMadeCents, paymentsReceivedCents },
  };
}

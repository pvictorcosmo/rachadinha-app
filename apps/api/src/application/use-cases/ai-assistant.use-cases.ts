import {
  CATEGORIES,
  firstName,
  fold,
  formatBRL,
  parseAmountToCents,
  parseBotMessage,
  type BalanceExplanationResponse,
  type ExpenseDraftResponse,
} from '@rachadinha/shared';
import { DomainError, invalid } from '../../domain/domain-error';
import type { Member, User } from '../../domain/entities';
import type { Dependencies } from '../ports/dependencies';
import { matchNames } from './bot.use-cases';
import { effectOn, loadLedger } from './ledger.service';

/**
 * Words that need real interpretation (who paid, unit prices, partial splits). When none of them
 * appear and the text has a single amount, the bot's rule-based reader is enough: instant, free and
 * available even when the AI is off.
 */
const NEEDS_AI = /\b(?:divid\w*|divide|racha\w*|rate\w*|repart\w*|comigo|metade|cada|unidades?|unid|und|un|pagou|pagaram|cotas?|porcentagem|por cento|menos|exceto|sem|x)\b|%|\d\s*x\b/;

const CATEGORY_RULES: [RegExp, (typeof CATEGORIES)[number]][] = [
  [/\b(?:supermercado|mercado|atacadao|hortifruti|feira|padaria|acougue)\b/, 'mercado'],
  [/\b(?:restaurante|lanchonete|cafeteria|pizza\w*|delivery|ifood|hamburguer\w*|bar|almoco|jantar|lanche)\b/, 'comida fora'],
  [/\b(?:uber|99|taxi|gasolina|combustivel|estacionamento|pedagio|onibus|metro|passagem)\b/, 'transporte'],
  [/\b(?:aluguel|condominio|iptu)\b/, 'moradia'],
  [/\b(?:luz|energia|agua|internet|gas|celular|telefone|conta de)\b/, 'contas'],
  [/\b(?:faxina|limpeza|diarista|detergente|sabao)\b/, 'limpeza'],
  [/\b(?:hotel|pousada|airbnb|hospedagem|viagem)\b/, 'viagem'],
  [/\b(?:cinema|show|ingresso|festa|balada|jogo)\b/, 'lazer'],
];

export function guessCategory(text: string): string {
  const folded = fold(text);
  return CATEGORY_RULES.find(([pattern]) => pattern.test(folded))?.[1] ?? 'geral';
}

/** Every amount written in the text, in cents ("86", "R$ 3,90", "1.234,56"). */
function amountsIn(text: string): Set<number> {
  const found = new Set<number>();
  for (const match of text.matchAll(/\d[\d.,]*/g)) {
    const cents = parseAmountToCents(match[0].replace(/[.,]$/, ''));
    if (cents) found.add(cents);
  }
  return found;
}

/** Simple sentences ("mercado 240 todos", "uber 32 com diego") understood without calling the AI. */
function draftByRules(text: string, members: Member[], me: Member): ExpenseDraftResponse | null {
  const folded = fold(text);
  if (NEEDS_AI.test(folded) || (folded.match(/\d[\d.,]*/g) ?? []).length !== 1) return null;
  const command = parseBotMessage(text);
  if (command.kind !== 'expense') return null;
  let participantMemberIds: number[] | null = null;
  if (command.people.scope === 'named') {
    const { matched, missing } = matchNames(command.people.names, members, me);
    if (missing.length) return null; // let the AI (or the person) sort out unknown names
    participantMemberIds = [...new Set([me.id, ...matched.map((m) => m.id)])];
  }
  return {
    description: command.description,
    amountCents: command.amountCents,
    quantity: 1,
    unitPriceCents: null,
    category: guessCategory(text),
    payerMemberIds: [me.id],
    participantMemberIds,
    everyone: participantMemberIds === null,
    confidence: 0.9,
    note: null,
    source: 'rules',
  };
}

/**
 * Checks the model's answer against the text: amounts must come from what was written, and people
 * in the split must have been mentioned. Anything doubtful lowers confidence and explains why.
 */
function reviewAiDraft(draft: ExpenseDraftResponse, text: string, members: Member[], me: Member): ExpenseDraftResponse {
  const notes: string[] = draft.note ? [draft.note] : [];
  let confidence = draft.confidence;
  const written = amountsIn(text);
  const valueSeen =
    draft.amountCents === null ||
    written.has(draft.amountCents) ||
    (draft.unitPriceCents !== null && written.has(draft.unitPriceCents)) ||
    // "6 de 3,90" style: the text holds the quantity and the unit price, the total is computed
    [...written].some((cents) => cents * draft.quantity === draft.amountCents);
  if (!valueSeen) {
    confidence = Math.min(confidence, 0.4);
    notes.push(`Confira o valor: não achei ${formatBRL(draft.amountCents!)} no texto.`);
  }

  let participantMemberIds = draft.participantMemberIds;
  if (participantMemberIds && !draft.everyone) {
    const folded = fold(text);
    const mentioned = (id: number) => {
      if (id === me.id) return true;
      const member = members.find((m) => m.id === id);
      return !!member && fold(member.name).split(/\s+/).some((word) => word.length > 1 && new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(folded));
    };
    const dropped = participantMemberIds.filter((id) => !mentioned(id));
    if (dropped.length) {
      participantMemberIds = participantMemberIds.filter(mentioned);
      confidence = Math.min(confidence, 0.6);
      const names = dropped.map((id) => firstName(members.find((m) => m.id === id)?.name ?? '')).join(', ');
      notes.push(`Tirei ${names} da divisão: não foi citado no texto.`);
    }
  }
  return { ...draft, participantMemberIds, confidence, note: notes.join(' ').slice(0, 240) || null, source: 'ai' };
}

export async function draftExpenseFromText(deps: Dependencies, user: User, groupId: number, rawText: string): Promise<ExpenseDraftResponse> {
  const { members, me } = await loadLedger(deps, user, groupId);
  const text = rawText.trim();
  if (!text) throw invalid('Descreva a despesa para a IA interpretar.', 'aiExpenseText');

  const quick = draftByRules(text, members, me);
  if (quick) return quick;

  const draft = await deps.aiAssistant.draftExpense(
    text,
    members.map(({ id, name }) => ({ id, name })),
    me.id,
  );
  return reviewAiDraft(draft, text, members, me);
}

interface BalanceFacts {
  balanceCents: number;
  expenseEffectCents: number;
  paymentsMadeCents: number;
  paymentsReceivedCents: number;
  example?: { description: string; spentOn: string; effectCents: number };
}

/** Plain explanation from the numbers alone; used when the AI is off or its answer can't be trusted. */
export function explainFromNumbers(facts: BalanceFacts): string {
  const { balanceCents: b, expenseEffectCents: e, paymentsMadeCents: made, paymentsReceivedCents: received, example } = facts;
  const sentences = [b > 0 ? `Você tem ${formatBRL(b)} a receber.` : b < 0 ? `Você deve ${formatBRL(-b)}.` : 'Seu saldo está zerado: ninguém te deve e você não deve nada.'];
  const when = example ? ` (por exemplo, ${example.description} em ${example.spentOn.slice(8, 10)}/${example.spentOn.slice(5, 7)})` : '';
  if (e > 0) sentences.push(`Nas despesas, você pagou ${formatBRL(e)} a mais do que a sua parte${when}.`);
  if (e < 0) sentences.push(`Nas despesas, a sua parte passou ${formatBRL(-e)} do que você pagou${when}.`);
  if (made || received) {
    const parts = [made ? `já pagou ${formatBRL(made)}` : '', received ? `já recebeu ${formatBRL(received)}` : ''].filter(Boolean);
    sentences.push(`Em acertos, você ${parts.join(' e ')}.`);
  }
  return sentences.join(' ');
}

export async function explainMemberBalance(deps: Dependencies, user: User, groupId: number): Promise<BalanceExplanationResponse> {
  const ledger = await loadLedger(deps, user, groupId);
  const { expenses, settlements, me, balances } = ledger;
  const expenseEffects = expenses.map((expense) => ({
    id: expense.id,
    description: expense.description,
    spentOn: expense.spentOn,
    amountCents: expense.amountCents,
    effectCents: effectOn(expense, me.id),
  }));
  const relevantExpenses = expenseEffects.filter((expense) => expense.effectCents !== 0).sort((a, b) => b.spentOn.localeCompare(a.spentOn) || b.id - a.id);
  const expenseEffectCents = expenseEffects.reduce((total, expense) => total + expense.effectCents, 0);
  const paymentsMadeCents = settlements.filter((s) => s.fromMember === me.id).reduce((total, s) => total + s.cents, 0);
  const paymentsReceivedCents = settlements.filter((s) => s.toMember === me.id).reduce((total, s) => total + s.cents, 0);
  const balanceCents = balances.get(me.id) ?? 0;
  const totals = { expenseEffectCents, paymentsMadeCents, paymentsReceivedCents };
  const biggest = [...relevantExpenses].sort((a, b) => Math.abs(b.effectCents) - Math.abs(a.effectCents))[0];

  let explanation: string;
  let source: 'ai' | 'rules' = 'ai';
  try {
    explanation = await deps.aiAssistant.explainBalance({
      balanceCents,
      ...totals,
      expenses: relevantExpenses.slice(0, 60).map(({ description, spentOn, amountCents, effectCents }) => ({ description, spentOn, amountCents, effectCents })),
    });
  } catch (error) {
    // AI off, slow or unreliable: the numbers still explain themselves.
    if (!(error instanceof DomainError)) console.error('AI balance explanation failed', error);
    explanation = explainFromNumbers({ balanceCents, ...totals, example: biggest });
    source = 'rules';
  }
  return { balanceCents, explanation, source, expenses: relevantExpenses.slice(0, 60), totals };
}

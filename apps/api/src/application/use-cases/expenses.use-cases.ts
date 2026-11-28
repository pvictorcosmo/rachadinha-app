import {
  buildPixCopyPaste,
  CATEGORIES,
  formatItemName,
  SPLIT_MODES,
  validateSplit,
  type CreateExpenseRequest,
  type CreateSettlementRequest,
  type ExpenseDetail,
  type PixResponse,
} from '@rachadinha/shared';
import { invalid, notFound } from '../../domain/domain-error';
import type { Expense, Member, User } from '../../domain/entities';
import { MESSAGES } from '../../domain/messages';
import type { Dependencies } from '../ports/dependencies';
import { effectsMap, loadLedger, sharesOf } from './ledger.service';
import { photoUrl } from '@rachadinha/shared';

const today = (deps: Dependencies) => deps.clock.now().toISOString().slice(0, 10);

const SPLIT_MESSAGES = {
  noParticipants: MESSAGES.splitNoParticipants,
  invalidValue: MESSAGES.splitInvalidValue,
  exactMismatch: MESSAGES.splitExactMismatch,
  percentMismatch: MESSAGES.splitPercentMismatch,
} as const;

async function prepareExpense(
  deps: Dependencies,
  user: User,
  groupId: number,
  request: CreateExpenseRequest,
  source: Expense['source'],
) {
  const { members, me } = await loadLedger(deps, user, groupId);
  const memberIds = new Set(members.map((m) => m.id));
  const description = formatItemName(request.description ?? '').slice(0, 80);
  if (!description) throw invalid('Diga o que foi a despesa.', 'description');
  if (!Number.isSafeInteger(request.amountCents) || request.amountCents <= 0) throw invalid('Digite um valor maior que zero.', 'amount');
  const quantity = request.quantity ?? 1;
  const unitPriceCents = request.unitPriceCents ?? null;
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100_000) throw invalid('Confira a quantidade de itens.', 'quantity');
  if (
    unitPriceCents !== null &&
    (!Number.isSafeInteger(unitPriceCents) || unitPriceCents <= 0 || unitPriceCents * quantity !== request.amountCents)
  ) {
    throw invalid('O valor total precisa corresponder ao preço por unidade vezes a quantidade.', 'unitPrice');
  }
  if (!SPLIT_MODES.includes(request.splitMode)) throw invalid(MESSAGES.splitInvalidValue, 'splitMode');

  const payers = request.payers?.length ? request.payers : [{ memberId: me.id, cents: request.amountCents }];
  if (payers.some((p) => !memberIds.has(p.memberId) || !Number.isSafeInteger(p.cents) || p.cents <= 0)) throw invalid(MESSAGES.memberNotInGroup, 'payers');
  if (new Set(payers.map((p) => p.memberId)).size !== payers.length) throw invalid(MESSAGES.payersMismatch, 'payers');
  if (payers.reduce((s, p) => s + p.cents, 0) !== request.amountCents) throw invalid(MESSAGES.payersMismatch, 'payers');

  const everyone = !!request.everyone;
  const participants = everyone ? [] : (request.participants ?? []);
  if (!everyone) {
    if (participants.some((p) => !memberIds.has(p.memberId))) throw invalid(MESSAGES.memberNotInGroup, 'participants');
    if (new Set(participants.map((p) => p.memberId)).size !== participants.length) throw invalid(MESSAGES.splitInvalidValue, 'participants');
    const problem = validateSplit(request.amountCents, request.splitMode, participants);
    if (problem) throw invalid(SPLIT_MESSAGES[problem.code], `split_${problem.code}`);
  }

  const spentOn = /^\d{4}-\d{2}-\d{2}$/.test(request.spentOn ?? '') ? request.spentOn! : today(deps);
  const date = new Date(`${spentOn}T00:00:00.000Z`);
  if (date.toISOString().slice(0, 10) !== spentOn) throw invalid('Confira a data da despesa.', 'spentOn');
  const category = (CATEGORIES as readonly string[]).includes(request.category ?? '') ? request.category! : 'geral';
  return {
    members,
    me,
    values: {
      description,
      amountCents: request.amountCents,
      quantity,
      unitPriceCents,
      category,
      spentOn,
      splitMode: everyone ? ('equal' as const) : request.splitMode,
      everyone,
      source,
      payers,
      participants: participants.map((p) => ({ memberId: p.memberId, value: request.splitMode === 'equal' ? 1 : p.value })),
    },
  };
}

/**
 * Adds an expense. With `everyone`, the split is equal among all members and follows the member list
 * over time (people who join later take part too); `participants` is then ignored.
 */
export async function createExpense(
  deps: Dependencies,
  user: User,
  groupId: number,
  request: CreateExpenseRequest,
  source: Expense['source'] = 'app',
): Promise<{ expense: Expense; members: Member[]; me: Member }> {
  const { members, me, values } = await prepareExpense(deps, user, groupId, request, source);
  if (request.receiptId) {
    const receipt = await deps.receipts.find(request.receiptId);
    if (!receipt || receipt.groupId !== groupId || receipt.memberId !== me.id) throw notFound('Este recibo não está disponível para este grupo.', 'receipt');
  }
  const now = deps.clock.now().toISOString();
  const expense = await deps.expenses.create({
    groupId,
    ...values,
    source,
    createdByMember: me.id,
    createdAt: now,
  });
  if (request.receiptId) await deps.receipts.linkExpense(request.receiptId, expense.id);
  await deps.activity.add({
    groupId,
    memberId: me.id,
    kind: 'expense_added',
    data: { expenseId: expense.id, description: expense.description, amountCents: expense.amountCents, effects: effectsMap({ payers: values.payers, shares: sharesOf(expense, members) }) },
    createdAt: now,
  });
  return { expense, members, me };
}

export async function updateExpense(deps: Dependencies, user: User, groupId: number, expenseId: number, request: CreateExpenseRequest) {
  const current = await deps.expenses.findById(expenseId);
  if (!current || current.groupId !== groupId || current.deletedAt) throw notFound(MESSAGES.expenseNotFound, 'expense');
  const { members, me, values } = await prepareExpense(deps, user, groupId, request, current.source);
  const updated: Expense = { ...current, ...values };
  if (!(await deps.expenses.update(updated))) throw notFound(MESSAGES.expenseNotFound, 'expense');

  const before = effectsMap({ payers: current.payers, shares: sharesOf(current, members) });
  const after = effectsMap({ payers: updated.payers, shares: sharesOf(updated, members) });
  const effects = Object.fromEntries(
    members.map((member) => [String(member.id), (after[String(member.id)] ?? 0) - (before[String(member.id)] ?? 0)]).filter(([, effect]) => effect !== 0),
  );
  await deps.activity.add({
    groupId,
    memberId: me.id,
    kind: 'expense_edited',
    data: {
      expenseId,
      description: updated.description,
      oldDescription: current.description,
      amountCents: updated.amountCents,
      oldAmountCents: current.amountCents,
      effects,
    },
    createdAt: deps.clock.now().toISOString(),
  });
}

export async function expenseDetail(deps: Dependencies, user: User, groupId: number, expenseId: number): Promise<ExpenseDetail> {
  const { members, me } = await loadLedger(deps, user, groupId);
  const expense = await deps.expenses.findById(expenseId);
  if (!expense || expense.groupId !== groupId || expense.deletedAt) throw notFound(MESSAGES.expenseNotFound, 'expense');
  const nameOf = (id: number) => (id === me.id ? 'Você' : (members.find((m) => m.id === id)?.name ?? '—'));
  const valueOf = (id: number) => (expense.everyone ? 1 : (expense.participants.find((p) => p.memberId === id)?.value ?? 0));
  const avatars: ExpenseDetail['avatars'] = {};
  for (const m of members) {
    const memberUser = m.userId === null ? null : m.userId === user.id ? user : await deps.users.findById(m.userId);
    if (memberUser && (memberUser.avatarPhoto || memberUser.avatarEmoji)) avatars[m.id] = { avatarUrl: photoUrl(memberUser.avatarPhoto), avatarEmoji: memberUser.avatarEmoji };
  }
  return {
    id: expense.id,
    avatars,
    groupId,
    description: expense.description,
    amountCents: expense.amountCents,
    quantity: expense.quantity,
    unitPriceCents: expense.unitPriceCents,
    spentOn: expense.spentOn,
    category: expense.category,
    splitMode: expense.splitMode,
    everyone: expense.everyone,
    receiptId: (await deps.receipts.forExpense(expense.id))?.id,
    source: expense.source,
    createdByName: nameOf(expense.createdByMember),
    createdAt: expense.createdAt,
    payers: expense.payers.map((p) => ({ memberId: p.memberId, name: nameOf(p.memberId), cents: p.cents })),
    shares: sharesOf(expense, members).map((s) => ({ memberId: s.memberId, name: nameOf(s.memberId), cents: s.cents, value: valueOf(s.memberId) })),
    comments: (await deps.expenses.comments(expense.id)).map((c) => ({ id: c.id, memberId: c.memberId, name: nameOf(c.memberId), body: c.body, createdAt: c.createdAt })),
  };
}

export async function deleteExpense(deps: Dependencies, user: User, groupId: number, expenseId: number): Promise<Expense> {
  const { me } = await loadLedger(deps, user, groupId);
  const expense = await deps.expenses.findById(expenseId);
  if (!expense || expense.groupId !== groupId || expense.deletedAt) throw notFound(MESSAGES.expenseNotFound, 'expense');
  const now = deps.clock.now().toISOString();
  if (!(await deps.expenses.softDelete(expense.id, now))) throw notFound(MESSAGES.expenseNotFound, 'expense');
  await deps.activity.add({
    groupId,
    memberId: me.id,
    kind: 'expense_deleted',
    data: { expenseId: expense.id, description: expense.description, amountCents: expense.amountCents },
    createdAt: now,
  });
  return expense;
}

export async function addComment(deps: Dependencies, user: User, groupId: number, expenseId: number, rawBody: string) {
  const { me } = await loadLedger(deps, user, groupId);
  const expense = await deps.expenses.findById(expenseId);
  if (!expense || expense.groupId !== groupId || expense.deletedAt) throw notFound(MESSAGES.expenseNotFound, 'expense');
  const body = rawBody?.trim().slice(0, 500);
  if (!body) throw invalid('Escreva alguma coisa antes de enviar.', 'comment');
  const now = deps.clock.now().toISOString();
  const comment = await deps.expenses.addComment({ expenseId, memberId: me.id, body, createdAt: now });
  await deps.activity.add({ groupId, memberId: me.id, kind: 'comment_added', data: { expenseId, description: expense.description }, createdAt: now });
  return comment;
}

/** The debtor records a payment they have already made (Pix or cash). */
export async function recordSettlement(deps: Dependencies, user: User, groupId: number, request: CreateSettlementRequest) {
  const { members, me, transfers } = await loadLedger(deps, user, groupId);
  const ids = new Set(members.map((m) => m.id));
  if (!ids.has(request.fromMemberId) || !ids.has(request.toMemberId)) throw invalid(MESSAGES.memberNotInGroup, 'members');
  if (request.fromMemberId === request.toMemberId) throw invalid(MESSAGES.settlementSamePerson, 'samePerson');
  if (request.fromMemberId !== me.id) throw invalid('Só você pode registrar um pagamento que fez.', 'settlementPayer');
  if (!Number.isSafeInteger(request.amountCents) || request.amountCents <= 0) throw invalid('Digite um valor maior que zero.', 'amount');
  const currentDebt = transfers.find((transfer) => transfer.fromMemberId === me.id && transfer.toMemberId === request.toMemberId);
  if (!currentDebt || request.amountCents > currentDebt.cents) {
    throw invalid('Esta dívida mudou ou já foi acertada. Atualize os acertos antes de registrar o pagamento.', 'settlementNotOwed');
  }
  const now = deps.clock.now().toISOString();
  const settlement = await deps.settlements.create({
    groupId,
    fromMember: request.fromMemberId,
    toMember: request.toMemberId,
    cents: request.amountCents,
    method: request.method === 'cash' ? 'cash' : 'pix',
    createdByMember: me.id,
    createdAt: now,
  });
  const toName = members.find((m) => m.id === request.toMemberId)?.name;
  await deps.activity.add({
    groupId,
    memberId: request.fromMemberId,
    kind: 'settlement_added',
    data: { amountCents: request.amountCents, toName, effects: { [request.fromMemberId]: request.amountCents, [request.toMemberId]: -request.amountCents } },
    createdAt: now,
  });
  return settlement;
}

/** Pix "copia e cola" to pay a member of the group, with the amount filled in. */
export async function pixToMember(deps: Dependencies, user: User, groupId: number, toMemberId: number, amountCents: number): Promise<PixResponse> {
  const { members } = await loadLedger(deps, user, groupId);
  const target = members.find((m) => m.id === toMemberId);
  if (!target) throw invalid(MESSAGES.memberNotInGroup, 'member');
  const receiver = target.userId ? await deps.users.findById(target.userId) : null;
  if (!receiver?.pixKey) throw notFound(MESSAGES.noPixKey(target.name), 'noPixKey');
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) throw invalid('Digite um valor maior que zero.', 'amount');
  return {
    copyPaste: buildPixCopyPaste({
      key: receiver.pixKey,
      keyType: receiver.pixKeyType ?? undefined,
      receiverName: receiver.name,
      amountCents,
      reference: `RACHA${groupId}`,
    }),
    receiverName: receiver.name,
    key: receiver.pixKey,
    amountCents,
  };
}

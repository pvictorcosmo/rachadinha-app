import { firstName, fold, formatBRL, parseBotMessage, phoneVariants, type BotCommand, type Share } from '@rachadinha/shared';
import { DomainError } from '../../domain/domain-error';
import type { Expense, Member, User } from '../../domain/entities';
import type { Dependencies } from '../ports/dependencies';
import { createExpense, deleteExpense } from './expenses.use-cases';
import { home } from './groups.use-cases';
import { sharesOf } from './ledger.service';

/**
 * The Rachadinha bot in a private WhatsApp chat.
 *
 * "leite 100 todos" → whoever sent it paid R$ 100,00, split among the whole group ("todo o grupo",
 * which also includes people who join later). With more than one group, the bot asks which one with
 * buttons. After saving, it replies with a "Desfazer" button and tells every other person in the group
 * (with an account) through an approved template message.
 */
export interface IncomingMessage {
  id: string;
  /** Sender's WhatsApp id (digits, may lack the extra 9 of Brazilian mobiles). */
  from: string;
  type: 'text' | 'reply' | 'other';
  text?: string;
  /** Id of the button or list row the person tapped. */
  replyId?: string;
}

const PENDING_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_BUTTONS = 3;
const MAX_LIST_ROWS = 10;

const clip = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max - 1)}…`);
const joinNames = (names: string[]) => (names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`);

export function helpText(name?: string) {
  return [
    `Oi${name ? `, ${firstName(name)}` : ''}! Eu lanço despesas no Rachadinha por aqui.`,
    '',
    'Mande assim:',
    '• *mercado 240 todos*: divide com o grupo todo',
    '• *uber 32 eu e diego*: só você e o Diego',
    '• *saldo*: quanto você deve e quanto te devem',
    '• *desfazer*: apaga a última que você mandou',
    '',
    'Quem manda a mensagem é quem pagou.',
  ].join('\n');
}

export async function handleIncomingMessage(deps: Dependencies, message: IncomingMessage): Promise<void> {
  const now = deps.clock.now();
  if (!(await deps.botState.markProcessed(message.id, now.toISOString()))) return; // WhatsApp retry

  const to = message.from;
  const user = await deps.users.findByPhones(phoneVariants(message.from));
  if (!user) {
    await deps.whatsapp.sendText(
      to,
      `Oi! Ainda não achei uma conta do Rachadinha com este número.\n\nEntre em ${deps.secrets.siteUrl}, cadastre este celular na tela Conta e depois é só me mandar as despesas por aqui.`,
    );
    return;
  }

  try {
    if (message.type === 'reply' && message.replyId) return await handleReply(deps, user, to, message.replyId);
    if (message.type !== 'text' || !message.text) {
      await deps.whatsapp.sendText(to, 'Por enquanto eu entendo só mensagens de texto. Exemplo: *mercado 240 todos*');
      return;
    }
    await handleCommand(deps, user, to, parseBotMessage(message.text));
  } catch (error) {
    if (error instanceof DomainError) {
      await deps.whatsapp.sendText(to, error.message);
      return;
    }
    throw error;
  }
}

async function handleCommand(deps: Dependencies, user: User, to: string, command: BotCommand) {
  switch (command.kind) {
    case 'help':
      return deps.whatsapp.sendText(to, helpText(user.name));
    case 'unknown':
      return deps.whatsapp.sendText(to, `Não entendi. ${helpText()}`);
    case 'balance':
      return sendBalance(deps, user, to);
    case 'undo':
      return undoLast(deps, user, to);
    case 'expense':
      return startExpense(deps, user, to, command);
  }
}

async function startExpense(deps: Dependencies, user: User, to: string, command: Extract<BotCommand, { kind: 'expense' }>) {
  const memberships = await deps.groups.membershipsOf(user.id);
  if (!memberships.length) {
    await deps.whatsapp.sendText(to, `Você ainda não está em nenhum grupo. Crie um em ${deps.secrets.siteUrl} e me mande de novo.`);
    return;
  }
  if (memberships.length === 1) return saveExpense(deps, user, to, memberships[0].groupId, command);

  const now = deps.clock.now().toISOString();
  const pendingId = await deps.botState.savePending(user.id, JSON.stringify(command), now);
  const groups = (await Promise.all(memberships.map((m) => deps.groups.findById(m.groupId)))).filter((g) => g !== null);
  const question = `Em qual grupo eu lanço *${command.description}* de ${formatBRL(command.amountCents)}?`;
  if (groups.length <= MAX_BUTTONS) {
    await deps.whatsapp.sendButtons(
      to,
      question,
      groups.map((g) => ({ id: `g:${pendingId}:${g.id}`, title: clip(g.name, 20) })),
    );
  } else {
    await deps.whatsapp.sendList(
      to,
      question,
      'Escolher grupo',
      groups.slice(0, MAX_LIST_ROWS).map((g) => ({ id: `g:${pendingId}:${g.id}`, title: clip(g.name, 24) })),
    );
  }
}

async function handleReply(deps: Dependencies, user: User, to: string, replyId: string) {
  const groupChoice = /^g:(\d+):(\d+)$/.exec(replyId);
  if (groupChoice) {
    const now = deps.clock.now();
    const stored = await deps.botState.takePending(Number(groupChoice[1]), user.id, now.toISOString(), new Date(now.getTime() - PENDING_TTL_MS).toISOString());
    if (!stored) {
      await deps.whatsapp.sendText(to, 'Essa escolha já foi usada ou venceu. Mande a despesa de novo.');
      return;
    }
    return saveExpense(deps, user, to, Number(groupChoice[2]), JSON.parse(stored) as Extract<BotCommand, { kind: 'expense' }>);
  }
  const undo = /^u:(\d+)$/.exec(replyId);
  if (undo) return undoExpense(deps, user, to, Number(undo[1]));
  await deps.whatsapp.sendText(to, helpText(user.name));
}

/** Finds group members by what the person typed ("ana", "bruno"). */
export function matchNames(names: string[], members: Member[], me: Member): { matched: Member[]; missing: string[] } {
  const matched: Member[] = [];
  const missing: string[] = [];
  const others = members.filter((m) => m.id !== me.id);
  for (const raw of names) {
    const wanted = fold(raw);
    const exactFirst = others.filter((m) => fold(firstName(m.name)) === wanted);
    const candidates = exactFirst.length ? exactFirst : others.filter((m) => fold(m.name).split(/\s+/).some((w) => w.startsWith(wanted)));
    if (candidates.length === 1) matched.push(candidates[0]);
    else missing.push(raw);
  }
  return { matched, missing };
}

async function saveExpense(deps: Dependencies, user: User, to: string, groupId: number, command: Extract<BotCommand, { kind: 'expense' }>) {
  const group = await deps.groups.findById(groupId);
  const members = await deps.groups.members(groupId);
  const me = members.find((m) => m.userId === user.id);
  if (!group || !me) {
    await deps.whatsapp.sendText(to, 'Não achei esse grupo na sua conta. Mande a despesa de novo.');
    return;
  }

  let everyone = true;
  let participantIds: number[] = [];
  if (command.people.scope === 'named') {
    const { matched, missing } = matchNames(command.people.names, members, me);
    if (missing.length) {
      const list = joinNames(members.filter((m) => m.id !== me.id).map((m) => firstName(m.name)));
      await deps.whatsapp.sendText(
        to,
        `Não achei *${joinNames(missing)}* em ${group.name}. Pessoas do grupo: ${list}.\n\nMande de novo usando esses nomes, ou *todos* para dividir com o grupo inteiro.`,
      );
      return;
    }
    everyone = false;
    participantIds = [...new Set([me.id, ...matched.map((m) => m.id)])];
  }

  const { expense } = await createExpense(
    deps,
    user,
    groupId,
    {
      description: command.description,
      amountCents: command.amountCents,
      payers: [{ memberId: me.id, cents: command.amountCents }],
      splitMode: 'equal',
      everyone,
      participants: participantIds.map((memberId) => ({ memberId, value: 1 })),
    },
    'whatsapp',
  );
  const shares = sharesOf(expense, members);
  const notified = await notifyMembers(deps, user, me, members, group.name, expense, shares);

  const who = everyone ? 'dividido entre todo o grupo' : `dividido entre você e ${joinNames(participantIds.filter((id) => id !== me.id).map((id) => firstName(members.find((m) => m.id === id)!.name)))}`;
  const lines = [`Lancei *${expense.description}* de ${formatBRL(expense.amountCents)} em *${group.name}*, ${who}. ${describeShares(shares, me.id)}`];
  if (everyone) lines.push('Quem entrar no grupo depois também divide esta.');
  if (notified.length) lines.push(`Avisei ${joinNames(notified)}.`);
  await deps.whatsapp.sendButtons(to, lines.join('\n'), [{ id: `u:${expense.id}`, title: 'Desfazer' }]);
}

/** "R$ 25,00 para cada." or, when cents don't divide evenly, says who absorbs them. */
export function describeShares(shares: Share[], myMemberId: number): string {
  const values = [...new Set(shares.map((s) => s.cents))];
  if (values.length === 1) return `${formatBRL(values[0])} para cada.`;
  const mine = shares.find((s) => s.memberId === myMemberId)?.cents;
  const others = shares.filter((s) => s.memberId !== myMemberId).map((s) => s.cents);
  if (mine !== undefined && new Set(others).size === 1) return `${formatBRL(others[0])} para cada; você fica com ${formatBRL(mine)} por causa dos centavos.`;
  return `Sua parte: ${formatBRL(mine ?? 0)}.`;
}

/**
 * Tells every other person with an account, through the approved template (they may not have
 * talked to the bot in the last 24 h). A failure to notify never undoes the expense.
 */
async function notifyMembers(deps: Dependencies, user: User, me: Member, members: Member[], groupName: string, expense: Expense, shares: Share[]) {
  const notified: string[] = [];
  for (const member of members) {
    if (member.id === me.id || !member.userId) continue;
    const target = await deps.users.findById(member.userId);
    if (!target?.phone) continue;
    const share = shares.find((s) => s.memberId === member.id)?.cents ?? 0;
    try {
      await deps.whatsapp.sendTemplate(target.phone, deps.secrets.templates.expenseNotice, [
        firstName(user.name),
        expense.description,
        formatBRL(expense.amountCents),
        groupName,
        share ? formatBRL(share) : 'nada, você não entrou nesta',
        `${deps.secrets.siteUrl}/grupos/${expense.groupId}/despesas/${expense.id}`,
      ]);
      notified.push(firstName(member.name));
    } catch (error) {
      console.error('Falha ao avisar membro no WhatsApp', member.id, error);
    }
  }
  return notified;
}

async function undoExpense(deps: Dependencies, user: User, to: string, expenseId: number) {
  const expense = await deps.expenses.findById(expenseId);
  const memberships = await deps.groups.membershipsOf(user.id);
  const mine = expense && memberships.some((m) => m.id === expense.createdByMember);
  if (!expense || !mine) {
    await deps.whatsapp.sendText(to, 'Só quem lançou a despesa pode desfazer por aqui.');
    return;
  }
  if (expense.deletedAt) {
    await deps.whatsapp.sendText(to, `*${expense.description}* já tinha sido desfeita.`);
    return;
  }
  await deleteExpense(deps, user, expense.groupId, expense.id);
  const group = await deps.groups.findById(expense.groupId);
  await deps.whatsapp.sendText(to, `Pronto, desfiz *${expense.description}* de ${formatBRL(expense.amountCents)} em ${group?.name ?? 'seu grupo'}.`);
}

async function undoLast(deps: Dependencies, user: User, to: string) {
  const memberships = await deps.groups.membershipsOf(user.id);
  const last = await deps.expenses.lastCreatedBy(
    memberships.map((m) => m.id),
    'whatsapp',
  );
  if (!last) {
    await deps.whatsapp.sendText(to, 'Não achei nenhuma despesa sua lançada por aqui para desfazer.');
    return;
  }
  return undoExpense(deps, user, to, last.id);
}

async function sendBalance(deps: Dependencies, user: User, to: string) {
  const summary = await home(deps, user);
  if (!summary.groups.length) {
    await deps.whatsapp.sendText(to, `Você ainda não está em nenhum grupo. Crie um em ${deps.secrets.siteUrl}`);
    return;
  }
  const line = (cents: number) => (cents > 0 ? `te devem ${formatBRL(cents)}` : cents < 0 ? `você deve ${formatBRL(-cents)}` : 'tudo certo');
  const lines = summary.groups.map((g) => `• ${g.name}: ${line(g.myBalanceCents)}`);
  const total = summary.totals.netCents;
  await deps.whatsapp.sendText(
    to,
    [`*No total, ${line(total)}.*`, '', ...lines, '', `Para acertar com Pix: ${deps.secrets.siteUrl}/acertos`].join('\n'),
  );
}

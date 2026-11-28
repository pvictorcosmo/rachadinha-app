import { Hono } from 'hono';
import type { CreateExpenseRequest } from '@rachadinha/shared';
import { listActivity } from '../../application/use-cases/activity.use-cases';
import { draftExpenseFromText, explainMemberBalance } from '../../application/use-cases/ai-assistant.use-cases';
import { addComment, createExpense, deleteExpense, expenseDetail, pixToMember, recordSettlement, updateExpense } from '../../application/use-cases/expenses.use-cases';
import { sendReminder } from '../../application/use-cases/notifications.use-cases';
import { deleteReceipt, extractReceipt, receiptImage } from '../../application/use-cases/receipts.use-cases';
import { addPlaceholderMember, createGroup, deleteGroup, groupDetail, home, joinGroup, joinGroupAsGuest, leaveGroup, recoverGuestAccess, setGuestPassword, updateGroup, viewInvite } from '../../application/use-cases/groups.use-cases';
import { invalid } from '../../domain/domain-error';
import type { ApiEnv } from '../http-context';
import { currentUser, requireSession, setSessionCookie } from '../middleware/session';
import { intParam, readBody, schemas } from '../request-parsing';

export const groupRoutes = new Hono<ApiEnv>();

// Invites can be viewed before logging in (the page then asks for the phone).
groupRoutes.get('/invites/:token', async (c) => c.json(await viewInvite(c.get('deps'), await currentUser(c), c.req.param('token'))));

groupRoutes.use('/home', requireSession);
groupRoutes.use('/activity', requireSession);
groupRoutes.use('/groups', requireSession);
groupRoutes.use('/groups/*', requireSession);

groupRoutes.get('/home', async (c) => c.json(await home(c.get('deps'), c.get('user'))));
groupRoutes.get('/activity', async (c) => c.json(await listActivity(c.get('deps'), c.get('user'))));

groupRoutes.post('/invites/:token/join', async (c) => {
  const body = await readBody(c, schemas.joinGroup);
  const user = await currentUser(c);
  if (user) return c.json(await joinGroup(c.get('deps'), user, c.req.param('token'), body));
  const result = await joinGroupAsGuest(c.get('deps'), c.req.param('token'), body);
  setSessionCookie(c, result.sessionToken);
  return c.json({ groupId: result.groupId });
});

groupRoutes.post('/invites/:token/recover', async (c) => {
  const { password } = await readBody(c, schemas.recoverGuest);
  const clientIp = c.req.header('cf-connecting-ip') ?? 'unknown';
  const result = await recoverGuestAccess(c.get('deps'), c.req.param('token'), password, clientIp);
  setSessionCookie(c, result.sessionToken);
  return c.json({ groupId: result.groupId });
});

groupRoutes.post('/guest-password', requireSession, async (c) => {
  const { password } = await readBody(c, schemas.guestPassword);
  await setGuestPassword(c.get('deps'), c.get('user'), password);
  return c.json({ ok: true });
});

groupRoutes.post('/groups', async (c) => {
  const body = await readBody(c, schemas.createGroup);
  const group = await createGroup(c.get('deps'), c.get('user'), body);
  return c.json({ id: group.id }, 201);
});

groupRoutes.get('/groups/:groupId', async (c) => c.json(await groupDetail(c.get('deps'), c.get('user'), intParam(c, 'groupId'))));

groupRoutes.patch('/groups/:groupId', async (c) => {
  await updateGroup(c.get('deps'), c.get('user'), intParam(c, 'groupId'), await readBody(c, schemas.updateGroup));
  return c.json({ ok: true });
});

groupRoutes.delete('/groups/:groupId', async (c) => {
  await deleteGroup(c.get('deps'), c.get('user'), intParam(c, 'groupId'));
  return c.json({ ok: true });
});

groupRoutes.post('/groups/:groupId/leave', async (c) => {
  await leaveGroup(c.get('deps'), c.get('user'), intParam(c, 'groupId'));
  return c.json({ ok: true });
});

groupRoutes.post('/groups/:groupId/members', async (c) => {
  const { name } = await readBody(c, schemas.addMember);
  const member = await addPlaceholderMember(c.get('deps'), c.get('user'), intParam(c, 'groupId'), name);
  return c.json({ id: member.id }, 201);
});

groupRoutes.post('/groups/:groupId/expenses', async (c) => {
  const body = (await readBody(c, schemas.createExpense)) as CreateExpenseRequest;
  const { expense } = await createExpense(c.get('deps'), c.get('user'), intParam(c, 'groupId'), body);
  return c.json({ id: expense.id }, 201);
});

groupRoutes.post('/groups/:groupId/expenses/draft', async (c) => {
  const { text } = await readBody(c, schemas.expenseAssistant);
  return c.json(await draftExpenseFromText(c.get('deps'), c.get('user'), intParam(c, 'groupId'), text));
});

groupRoutes.post('/groups/:groupId/balance/explanation', async (c) => {
  await readBody(c, schemas.balanceExplanation);
  return c.json(await explainMemberBalance(c.get('deps'), c.get('user'), intParam(c, 'groupId')));
});

groupRoutes.get('/groups/:groupId/expenses/:expenseId', async (c) =>
  c.json(await expenseDetail(c.get('deps'), c.get('user'), intParam(c, 'groupId'), intParam(c, 'expenseId'))),
);

groupRoutes.post('/groups/:groupId/reminders', async (c) => {
  const { targetMemberId } = await readBody(c, schemas.reminder);
  return c.json(await sendReminder(c.get('deps'), c.get('user'), intParam(c, 'groupId'), targetMemberId));
});

groupRoutes.post('/groups/:groupId/receipts/extract', async (c) => {
  const length = Number(c.req.header('content-length') ?? 0);
  if (length > 12 * 1024 * 1024 + 64 * 1024) return c.json({ message: 'A imagem e os detalhes ampliados excedem o limite permitido.', code: 'receiptSize' }, 400);
  let form: FormData;
  try {
    form = await c.req.formData();
  } catch {
    throw invalid('Não foi possível ler a imagem enviada.', 'receiptForm');
  }
  const file = form.get('file');
  if (!(file instanceof File)) return c.json({ message: 'Escolha uma imagem do recibo.', code: 'receiptFile' }, 400);
  const detailFiles = form.getAll('details');
  const validDetailFiles = detailFiles.filter((detail): detail is File => detail instanceof File && detail.type === 'image/jpeg');
  if (
    validDetailFiles.length !== detailFiles.length ||
    validDetailFiles.length > 3 ||
    validDetailFiles.some((detail) => detail.size === 0) ||
    validDetailFiles.reduce((total, detail) => total + detail.size, 0) > 4 * 1024 * 1024
  ) {
    return c.json({ message: 'Os detalhes ampliados da imagem são inválidos. Selecione a foto novamente.', code: 'receiptDetails' }, 400);
  }
  const details = await Promise.all(validDetailFiles.map(async (detail) => ({
    bytes: new Uint8Array(await detail.arrayBuffer()),
    mimeType: detail.type,
  })));
  const result = await extractReceipt(
    c.get('deps'),
    c.get('user'),
    intParam(c, 'groupId'),
    new Uint8Array(await file.arrayBuffer()),
    file.type,
    details,
  );
  return c.json(result, 201);
});

groupRoutes.get('/groups/:groupId/receipts/:receiptId/image', async (c) => {
  const receiptId = c.req.param('receiptId');
  if (!/^[a-z0-9]{32}$/.test(receiptId)) throw invalid('Endereço inválido.', 'param');
  const image = await receiptImage(c.get('deps'), c.get('user'), intParam(c, 'groupId'), receiptId);
  return c.body(image.body, 200, { 'Content-Type': image.mimeType, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
});

groupRoutes.delete('/groups/:groupId/receipts/:receiptId', async (c) => {
  const receiptId = c.req.param('receiptId');
  if (!/^[a-z0-9]{32}$/.test(receiptId)) throw invalid('Endereço inválido.', 'param');
  await deleteReceipt(c.get('deps'), c.get('user'), intParam(c, 'groupId'), receiptId);
  return c.json({ ok: true });
});

groupRoutes.patch('/groups/:groupId/expenses/:expenseId', async (c) => {
  const body = await readBody(c, schemas.updateExpense);
  await updateExpense(c.get('deps'), c.get('user'), intParam(c, 'groupId'), intParam(c, 'expenseId'), body);
  return c.json({ ok: true });
});

groupRoutes.delete('/groups/:groupId/expenses/:expenseId', async (c) => {
  await deleteExpense(c.get('deps'), c.get('user'), intParam(c, 'groupId'), intParam(c, 'expenseId'));
  return c.json({ ok: true });
});

groupRoutes.post('/groups/:groupId/expenses/:expenseId/comments', async (c) => {
  const { body } = await readBody(c, schemas.comment);
  const comment = await addComment(c.get('deps'), c.get('user'), intParam(c, 'groupId'), intParam(c, 'expenseId'), body);
  return c.json({ id: comment.id }, 201);
});

groupRoutes.post('/groups/:groupId/settlements', async (c) => {
  const body = await readBody(c, schemas.settlement);
  const settlement = await recordSettlement(c.get('deps'), c.get('user'), intParam(c, 'groupId'), body);
  return c.json({ id: settlement.id }, 201);
});

groupRoutes.get('/groups/:groupId/pix', async (c) => {
  const to = Number(c.req.query('to'));
  const amount = Number(c.req.query('amount'));
  if (!Number.isInteger(to) || !Number.isInteger(amount)) throw invalid('Endereço inválido.', 'param');
  return c.json(await pixToMember(c.get('deps'), c.get('user'), intParam(c, 'groupId'), to, amount));
});

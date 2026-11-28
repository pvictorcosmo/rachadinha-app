import { Hono } from 'hono';
import type { CreateExpenseRequest } from '@rachadinha/shared';
import { listActivity } from '../../application/use-cases/activity.use-cases';
import { addComment, createExpense, deleteExpense, expenseDetail, pixToMember, recordSettlement } from '../../application/use-cases/expenses.use-cases';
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

groupRoutes.get('/groups/:groupId/expenses/:expenseId', async (c) =>
  c.json(await expenseDetail(c.get('deps'), c.get('user'), intParam(c, 'groupId'), intParam(c, 'expenseId'))),
);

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

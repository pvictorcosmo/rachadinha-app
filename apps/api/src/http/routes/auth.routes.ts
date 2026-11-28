import { Hono } from 'hono';
import type { MeResponse, VerifyCodeResponse } from '@rachadinha/shared';
import { requestLoginCode, toUserView, updateProfile, verifyLoginCode } from '../../application/use-cases/auth.use-cases';
import type { ApiEnv } from '../http-context';
import { clearSessionCookie, currentUser, requireSession, setSessionCookie } from '../middleware/session';
import { readBody, schemas } from '../request-parsing';

export const authRoutes = new Hono<ApiEnv>();

authRoutes.post('/auth/code', async (c) => {
  const { phone } = await readBody(c, schemas.requestCode);
  return c.json(await requestLoginCode(c.get('deps'), phone));
});

authRoutes.post('/auth/verify', async (c) => {
  const body = await readBody(c, schemas.verifyCode);
  const { user, sessionToken } = await verifyLoginCode(c.get('deps'), body.phone, body.code, body.name);
  setSessionCookie(c, sessionToken);
  return c.json<VerifyCodeResponse>({ user: toUserView(user) });
});

authRoutes.post('/auth/logout', (c) => {
  clearSessionCookie(c);
  return c.json({ ok: true });
});

authRoutes.get('/me', async (c) => {
  const user = await currentUser(c);
  return c.json<MeResponse>({ user: user ? toUserView(user) : null });
});

authRoutes.patch('/me', requireSession, async (c) => {
  const body = await readBody(c, schemas.updateMe);
  const user = await updateProfile(c.get('deps'), c.get('user'), body as Parameters<typeof updateProfile>[2]);
  return c.json<MeResponse>({ user: toUserView(user) });
});

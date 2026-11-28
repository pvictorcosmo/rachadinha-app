import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { AuthOptions, AuthResponse, MeResponse } from '@rachadinha/shared';
import { changePassword, login, loginWithGoogle, signup, toUserView, updateProfile } from '../../application/use-cases/auth.use-cases';
import { invalid } from '../../domain/domain-error';
import { MESSAGES } from '../../domain/messages';
import type { ApiContext, ApiEnv } from '../http-context';
import { clearSessionCookie, currentUser, requireSession, setSessionCookie } from '../middleware/session';
import { readBody, schemas } from '../request-parsing';

export const authRoutes = new Hono<ApiEnv>();

const OAUTH_COOKIE = 'rch_oauth';

/** Only paths inside this site ("/grupos/1"), never "//evil.com" or "https://…". */
const safeNext = (value: string | undefined) => (value && value.startsWith('/') && !value.startsWith('//') ? value : '/');
const googleRedirectUri = (c: ApiContext) => `${new URL(c.req.url).origin}/api/auth/google/callback`;

authRoutes.get('/auth/options', (c) => {
  const deps = c.get('deps');
  return c.json<AuthOptions>({ google: !!deps.google, whatsappBot: deps.whatsappEnabled });
});

authRoutes.post('/auth/signup', async (c) => {
  const current = await currentUser(c);
  const { user, sessionToken } = await signup(c.get('deps'), await readBody(c, schemas.signup), current);
  setSessionCookie(c, sessionToken);
  return c.json<AuthResponse>({ user: toUserView(user) }, current ? 200 : 201);
});

authRoutes.post('/auth/login', async (c) => {
  const { user, sessionToken } = await login(c.get('deps'), await readBody(c, schemas.login));
  setSessionCookie(c, sessionToken);
  return c.json<AuthResponse>({ user: toUserView(user) });
});

authRoutes.post('/auth/logout', (c) => {
  clearSessionCookie(c);
  return c.json({ ok: true });
});

authRoutes.post('/auth/password', requireSession, async (c) => {
  const user = await changePassword(c.get('deps'), c.get('user'), await readBody(c, schemas.changePassword));
  return c.json<MeResponse>({ user: toUserView(user) });
});

// "Entrar com Google": /api/auth/google?depois=/convite/abc → Google → /api/auth/google/callback → depois
authRoutes.get('/auth/google', (c) => {
  const deps = c.get('deps');
  if (!deps.google) throw invalid(MESSAGES.googleUnavailable, 'googleUnavailable');
  const state = deps.random.token(24);
  setCookie(c, OAUTH_COOKIE, `${state}|${safeNext(c.req.query('depois'))}`, {
    httpOnly: true,
    secure: new URL(c.req.url).protocol === 'https:',
    sameSite: 'Lax',
    path: '/api/auth/google',
    maxAge: 600,
  });
  return c.redirect(deps.google.authorizationUrl(state, googleRedirectUri(c)));
});

authRoutes.get('/auth/google/callback', async (c) => {
  const [state, next] = (getCookie(c, OAUTH_COOKIE) ?? '').split('|');
  deleteCookie(c, OAUTH_COOKIE, { path: '/api/auth/google' });
  const code = c.req.query('code');
  if (!state || state !== c.req.query('state') || !code) return c.redirect('/entrar?erro=google');
  try {
    const { sessionToken } = await loginWithGoogle(c.get('deps'), code, googleRedirectUri(c));
    setSessionCookie(c, sessionToken);
    return c.redirect(safeNext(next));
  } catch {
    return c.redirect('/entrar?erro=google');
  }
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

import type { MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { requireUser, SESSION_TTL_SECONDS, userFromSession } from '../../application/use-cases/auth.use-cases';
import type { ApiContext, ApiEnv } from '../http-context';

export const SESSION_COOKIE = 'rch_session';

export function setSessionCookie(c: ApiContext, token: string) {
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: new URL(c.req.url).protocol === 'https:',
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(c: ApiContext) {
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
}

export const currentUser = (c: ApiContext) => userFromSession(c.get('deps'), getCookie(c, SESSION_COOKIE));

/** Requires a logged-in user and exposes it as c.get('user'). */
export const requireSession: MiddlewareHandler<ApiEnv> = async (c, next) => {
  c.set('user', await requireUser(c.get('deps'), getCookie(c, SESSION_COOKIE)));
  await next();
};

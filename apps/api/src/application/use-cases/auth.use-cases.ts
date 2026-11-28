import { normalizePhone, photoUrl, type PixKeyType, type UserView } from '@rachadinha/shared';
import { conflict, invalid, tooMany, unauthenticated } from '../../domain/domain-error';
import type { User } from '../../domain/entities';
import { MESSAGES } from '../../domain/messages';
import type { Dependencies } from '../ports/dependencies';
import { cleanEmoji } from './photos.use-cases';

/**
 * Login with e-mail and password (no external service, no cost) or "Entrar com Google" when configured.
 * The session is a signed token "userId.expiresAtSeconds.hmac" kept in an HttpOnly cookie.
 */
export const SESSION_TTL_SECONDS = 60 * 24 * 60 * 60;
export const MIN_PASSWORD_LENGTH = 8;
const MAX_FAILURES = 10;
const FAILURE_WINDOW_MS = 15 * 60 * 1000;

export function toUserView(user: User): UserView {
  return {
    id: user.id,
    name: user.name,
    email: user.guestGroupId === null ? user.email : '',
    phone: user.phone,
    pixKey: user.pixKey,
    pixKeyType: user.pixKeyType,
    hasPassword: !!user.passwordHash,
    isGuest: user.guestGroupId !== null,
    avatarUrl: photoUrl(user.avatarPhoto),
    avatarEmoji: user.avatarEmoji,
  };
}

export function normalizeEmail(raw: string): string {
  const email = raw.trim().toLowerCase();
  if (email.length > 120 || email.endsWith('@guest.rachadinha.invalid') || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw invalid(MESSAGES.invalidEmail, 'email');
  }
  return email;
}

const cleanName = (raw: string) => raw.trim().replace(/\s+/g, ' ').slice(0, 60);

function checkPassword(password: string) {
  if (password.length < MIN_PASSWORD_LENGTH) throw invalid(MESSAGES.passwordTooShort, 'password');
  if (password.length > 200) throw invalid(MESSAGES.passwordTooShort, 'password');
}

export async function signup(deps: Dependencies, input: { name: string; email: string; password: string }, currentUser?: User | null) {
  const name = cleanName(input.name ?? '');
  if (!name) throw invalid(MESSAGES.nameRequired, 'nameRequired');
  const email = normalizeEmail(input.email ?? '');
  checkPassword(input.password ?? '');
  const existing = await deps.users.findByEmail(email);
  if (existing && existing.id !== currentUser?.id) throw conflict(MESSAGES.emailTaken, 'emailTaken');
  if (currentUser && currentUser.guestGroupId === null) throw conflict(MESSAGES.accountAlreadyExists, 'accountAlreadyExists');

  const passwordHash = await deps.passwords.hash(input.password);
  const user = currentUser
    ? await deps.users.update(currentUser.id, { name, email, passwordHash, guestGroupId: null, guestPasswordHash: null })
    : await deps.users.create({
        name,
        email,
        passwordHash,
        googleSub: null,
        phone: null,
        pixKey: null,
        pixKeyType: null,
        guestGroupId: null,
        guestPasswordHash: null,
        createdAt: deps.clock.now().toISOString(),
      });
  return { user, sessionToken: await createSessionToken(deps, user.id) };
}

/** Same answer for "no such e-mail" and "wrong password", and a cap on failures per e-mail. */
export async function login(deps: Dependencies, input: { email: string; password: string }) {
  const email = normalizeEmail(input.email ?? '');
  const now = deps.clock.now();
  const attempts = await deps.loginAttempts.find(email);
  const windowOpen = attempts && now.getTime() - new Date(attempts.windowStart).getTime() < FAILURE_WINDOW_MS;
  if (windowOpen && attempts.failures >= MAX_FAILURES) throw tooMany(MESSAGES.loginTooMany, 'loginTooMany');

  const user = await deps.users.findByEmail(email);
  const ok = !!user?.passwordHash && (await deps.passwords.verify(input.password ?? '', user.passwordHash));
  if (!user || !ok) {
    await deps.loginAttempts.save({
      key: email,
      failures: windowOpen ? attempts.failures + 1 : 1,
      windowStart: windowOpen ? attempts.windowStart : now.toISOString(),
    });
    throw unauthenticated(MESSAGES.loginFailed, 'loginFailed');
  }
  await deps.loginAttempts.remove(email);
  return { user, sessionToken: await createSessionToken(deps, user.id) };
}

/**
 * After Google confirms who the person is: the linked account, or the account with the same
 * verified e-mail (this is also how someone who forgot the password gets back in), or a new one.
 */
export async function loginWithGoogle(deps: Dependencies, code: string, redirectUri: string) {
  if (!deps.google) throw invalid(MESSAGES.googleUnavailable, 'googleUnavailable');
  const profile = await deps.google.exchangeCode(code, redirectUri).catch((error) => {
    console.error('Google login failed', error);
    throw invalid(MESSAGES.googleFailed, 'googleFailed');
  });
  let user = await deps.users.findByGoogleSub(profile.sub);
  if (!user && profile.emailVerified) {
    const byEmail = await deps.users.findByEmail(profile.email);
    if (byEmail) user = await deps.users.update(byEmail.id, { googleSub: profile.sub });
  }
  if (!user) {
    if (!profile.emailVerified) throw invalid(MESSAGES.googleFailed, 'googleFailed');
    user = await deps.users.create({
      name: cleanName(profile.name) || profile.email.split('@')[0],
      email: profile.email,
      passwordHash: null,
      googleSub: profile.sub,
      phone: null,
      pixKey: null,
      pixKeyType: null,
      guestGroupId: null,
      guestPasswordHash: null,
      createdAt: deps.clock.now().toISOString(),
    });
  }
  return { user, sessionToken: await createSessionToken(deps, user.id) };
}

export async function changePassword(deps: Dependencies, user: User, input: { currentPassword?: string; newPassword: string }) {
  if (user.passwordHash && !(await deps.passwords.verify(input.currentPassword ?? '', user.passwordHash))) {
    throw invalid(MESSAGES.currentPasswordWrong, 'currentPassword');
  }
  checkPassword(input.newPassword ?? '');
  return deps.users.update(user.id, { passwordHash: await deps.passwords.hash(input.newPassword) });
}

export async function createSessionToken(deps: Dependencies, userId: number): Promise<string> {
  const expires = Math.floor(deps.clock.now().getTime() / 1000) + SESSION_TTL_SECONDS;
  const payload = `${userId}.${expires}`;
  return `${payload}.${await deps.hasher.hmac(deps.secrets.sessionSecret, `session:${payload}`)}`;
}

/** The logged-in user, or null when the token is missing, tampered with or expired. */
export async function userFromSession(deps: Dependencies, token: string | undefined): Promise<User | null> {
  if (!token) return null;
  const [id, expires, signature] = token.split('.');
  if (!id || !expires || !signature) return null;
  const expected = await deps.hasher.hmac(deps.secrets.sessionSecret, `session:${id}.${expires}`);
  if (!(await deps.hasher.safeEqual(signature, expected))) return null;
  if (Number(expires) * 1000 < deps.clock.now().getTime()) return null;
  return deps.users.findById(Number(id));
}

export async function requireUser(deps: Dependencies, token: string | undefined): Promise<User> {
  const user = await userFromSession(deps, token);
  if (!user) throw unauthenticated(MESSAGES.sessionExpired, 'session');
  return user;
}

export async function updateProfile(
  deps: Dependencies,
  user: User,
  changes: { name?: string; pixKey?: string | null; pixKeyType?: PixKeyType | null; phone?: string | null; avatarEmoji?: string | null },
) {
  const name = changes.name === undefined ? undefined : cleanName(changes.name);
  if (name === '') throw invalid(MESSAGES.nameRequired, 'nameRequired');
  const pixKey = changes.pixKey === undefined ? undefined : changes.pixKey?.trim() || null;
  let phone: string | null | undefined;
  if (changes.phone !== undefined) {
    phone = changes.phone ? normalizePhone(changes.phone) : null;
    if (changes.phone && !phone) throw invalid(MESSAGES.invalidPhone, 'phone');
    const other = phone ? await deps.users.findByPhones([phone]) : null;
    if (other && other.id !== user.id) throw conflict(MESSAGES.phoneTaken, 'phoneTaken');
  }
  return deps.users.update(user.id, {
    ...(name ? { name } : {}),
    ...(pixKey !== undefined ? { pixKey, pixKeyType: pixKey ? (changes.pixKeyType ?? null) : null } : {}),
    ...(phone !== undefined ? { phone } : {}),
    ...(changes.avatarEmoji !== undefined ? { avatarEmoji: cleanEmoji(changes.avatarEmoji) } : {}),
  });
}

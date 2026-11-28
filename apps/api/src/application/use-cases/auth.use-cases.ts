import { normalizePhone, phoneVariants, type PixKeyType, type UserView } from '@rachadinha/shared';
import { invalid, tooMany, unauthenticated } from '../../domain/domain-error';
import type { User } from '../../domain/entities';
import { MESSAGES } from '../../domain/messages';
import type { Dependencies } from '../ports/dependencies';

/**
 * Login without password: a 6-digit code sent as a WhatsApp authentication template.
 * The session is a signed token "userId.expiresAtSeconds.hmac" kept in an HttpOnly cookie.
 */
export const CODE_TTL_MS = 10 * 60 * 1000;
export const CODE_RESEND_MS = 30 * 1000;
export const CODE_MAX_ATTEMPTS = 5;
export const SESSION_TTL_SECONDS = 60 * 24 * 60 * 60;

const codeHash = (deps: Dependencies, phone: string, code: string) => deps.hasher.hmac(deps.secrets.sessionSecret, `login:${phone}:${code}`);

export function toUserView(user: User): UserView {
  return { id: user.id, name: user.name, phone: user.phone, pixKey: user.pixKey, pixKeyType: user.pixKeyType };
}

export async function requestLoginCode(deps: Dependencies, rawPhone: string): Promise<{ phone: string; isNewUser: boolean }> {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw invalid(MESSAGES.invalidPhone, 'phone');
  const now = deps.clock.now();
  const existing = await deps.loginCodes.find(phone);
  if (existing && now.getTime() - new Date(existing.sentAt).getTime() < CODE_RESEND_MS) throw tooMany(MESSAGES.codeTooSoon, 'codeTooSoon');

  const code = deps.random.digits(6);
  await deps.loginCodes.save({
    phone,
    codeHash: await codeHash(deps, phone, code),
    expiresAt: new Date(now.getTime() + CODE_TTL_MS).toISOString(),
    attempts: 0,
    sentAt: now.toISOString(),
  });
  await deps.whatsapp.sendTemplate(phone, deps.secrets.templates.loginCode, [code], { copyCode: code });
  const user = await deps.users.findByPhones(phoneVariants(phone));
  return { phone, isNewUser: !user };
}

export async function verifyLoginCode(deps: Dependencies, rawPhone: string, code: string, name?: string): Promise<{ user: User; sessionToken: string }> {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw invalid(MESSAGES.invalidPhone, 'phone');
  const stored = await deps.loginCodes.find(phone);
  const now = deps.clock.now();
  if (!stored || new Date(stored.expiresAt) < now) throw invalid(MESSAGES.codeInvalid, 'code');
  if (stored.attempts >= CODE_MAX_ATTEMPTS) throw tooMany(MESSAGES.codeTooManyAttempts, 'codeAttempts');
  if (!(await deps.hasher.safeEqual(stored.codeHash, await codeHash(deps, phone, code.replace(/\D/g, ''))))) {
    await deps.loginCodes.countAttempt(phone);
    throw invalid(MESSAGES.codeInvalid, 'code');
  }

  let user = await deps.users.findByPhones(phoneVariants(phone));
  if (!user) {
    const cleanName = name?.trim().replace(/\s+/g, ' ');
    if (!cleanName) throw invalid(MESSAGES.nameRequired, 'nameRequired');
    user = await deps.users.create({ phone, name: cleanName.slice(0, 60), pixKey: null, pixKeyType: null, createdAt: now.toISOString() });
  }
  await deps.loginCodes.remove(phone);
  return { user, sessionToken: await createSessionToken(deps, user.id) };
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

export async function updateProfile(deps: Dependencies, user: User, changes: { name?: string; pixKey?: string | null; pixKeyType?: PixKeyType | null }) {
  const name = changes.name?.trim().replace(/\s+/g, ' ');
  if (changes.name !== undefined && !name) throw invalid(MESSAGES.nameRequired, 'nameRequired');
  const pixKey = changes.pixKey === undefined ? undefined : changes.pixKey?.trim() || null;
  return deps.users.update(user.id, {
    ...(name ? { name: name.slice(0, 60) } : {}),
    ...(pixKey !== undefined ? { pixKey, pixKeyType: pixKey ? (changes.pixKeyType ?? null) : null } : {}),
  });
}

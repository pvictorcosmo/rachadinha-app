import type { LoginAttemptRepository, UserRepository } from '../../application/ports/repositories.port';
import type { LoginAttempts, User } from '../../domain/entities';

type UserRow = {
  id: number;
  name: string;
  email: string;
  password_hash: string | null;
  google_sub: string | null;
  phone: string | null;
  pix_key: string | null;
  pix_key_type: User['pixKeyType'];
  guest_group_id: number | null;
  guest_password_hash: string | null;
  avatar_photo: string | null;
  avatar_emoji: string | null;
  created_at: string;
};

const toUser = (r: UserRow): User => ({
  id: r.id,
  name: r.name,
  email: r.email,
  passwordHash: r.password_hash,
  googleSub: r.google_sub,
  phone: r.phone,
  pixKey: r.pix_key,
  pixKeyType: r.pix_key_type,
  guestGroupId: r.guest_group_id,
  guestPasswordHash: r.guest_password_hash,
  avatarPhoto: r.avatar_photo ?? null,
  avatarEmoji: r.avatar_emoji ?? null,
  createdAt: r.created_at,
});

export class SqlUserRepository implements UserRepository {
  constructor(private readonly db: D1Database) {}

  private async one(sql: string, ...params: unknown[]) {
    const row = await this.db
      .prepare(sql)
      .bind(...params)
      .first<UserRow>();
    return row ? toUser(row) : null;
  }

  findById(id: number) {
    return this.one('SELECT * FROM users WHERE id = ?', id);
  }

  findByEmail(email: string) {
    return this.one('SELECT * FROM users WHERE email = ?', email.toLowerCase());
  }

  findByGoogleSub(sub: string) {
    return this.one('SELECT * FROM users WHERE google_sub = ?', sub);
  }

  findGuestByGroupAndPasswordHash(groupId: number, passwordHash: string) {
    return this.one('SELECT * FROM users WHERE guest_group_id = ? AND guest_password_hash = ?', groupId, passwordHash);
  }

  async findByPhones(phones: string[]) {
    if (!phones.length) return null;
    return this.one(`SELECT * FROM users WHERE phone IN (${phones.map(() => '?').join(',')}) LIMIT 1`, ...phones);
  }

  async create(user: Omit<User, 'id' | 'avatarPhoto' | 'avatarEmoji'>) {
    const row = await this.db
      .prepare('INSERT INTO users (name, email, password_hash, google_sub, phone, pix_key, pix_key_type, guest_group_id, guest_password_hash, avatar_photo, avatar_emoji, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *')
      .bind(user.name, user.email.toLowerCase(), user.passwordHash, user.googleSub, user.phone, user.pixKey, user.pixKeyType, user.guestGroupId, user.guestPasswordHash, null, null, user.createdAt)
      .first<UserRow>();
    return toUser(row!);
  }

  async update(id: number, changes: Partial<Pick<User, 'name' | 'email' | 'pixKey' | 'pixKeyType' | 'phone' | 'passwordHash' | 'googleSub' | 'guestGroupId' | 'guestPasswordHash' | 'avatarPhoto' | 'avatarEmoji'>>) {
    const next = { ...(await this.findById(id))!, ...changes };
    await this.db
      .prepare('UPDATE users SET name = ?, email = ?, pix_key = ?, pix_key_type = ?, phone = ?, password_hash = ?, google_sub = ?, guest_group_id = ?, guest_password_hash = ?, avatar_photo = ?, avatar_emoji = ? WHERE id = ?')
      .bind(next.name, next.email.toLowerCase(), next.pixKey, next.pixKeyType, next.phone, next.passwordHash, next.googleSub, next.guestGroupId, next.guestPasswordHash, next.avatarPhoto, next.avatarEmoji, id)
      .run();
    return next;
  }

  async deleteGuest(id: number) {
    await this.db.batch([
      this.db
        .prepare('DELETE FROM push_subscriptions WHERE user_id = ? AND EXISTS (SELECT 1 FROM users WHERE id = ? AND guest_group_id IS NOT NULL) AND NOT EXISTS (SELECT 1 FROM members WHERE user_id = ?)')
        .bind(id, id, id),
      this.db
        .prepare('DELETE FROM users WHERE id = ? AND guest_group_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM members WHERE user_id = ?)')
        .bind(id, id),
    ]);
  }
}

export class SqlLoginAttemptRepository implements LoginAttemptRepository {
  constructor(private readonly db: D1Database) {}

  async find(key: string): Promise<LoginAttempts | null> {
    const r = await this.db.prepare('SELECT * FROM login_attempts WHERE key = ?').bind(key).first<{ key: string; failures: number; window_start: string }>();
    return r ? { key: r.key, failures: r.failures, windowStart: r.window_start } : null;
  }

  async save(a: LoginAttempts) {
    await this.db
      .prepare('INSERT INTO login_attempts (key, failures, window_start) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET failures = excluded.failures, window_start = excluded.window_start')
      .bind(a.key, a.failures, a.windowStart)
      .run();
  }

  async remove(key: string) {
    await this.db.prepare('DELETE FROM login_attempts WHERE key = ?').bind(key).run();
  }
}

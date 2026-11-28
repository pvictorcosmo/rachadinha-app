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

  async findByPhones(phones: string[]) {
    if (!phones.length) return null;
    return this.one(`SELECT * FROM users WHERE phone IN (${phones.map(() => '?').join(',')}) LIMIT 1`, ...phones);
  }

  async create(user: Omit<User, 'id'>) {
    const row = await this.db
      .prepare('INSERT INTO users (name, email, password_hash, google_sub, phone, pix_key, pix_key_type, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING *')
      .bind(user.name, user.email.toLowerCase(), user.passwordHash, user.googleSub, user.phone, user.pixKey, user.pixKeyType, user.createdAt)
      .first<UserRow>();
    return toUser(row!);
  }

  async update(id: number, changes: Partial<Pick<User, 'name' | 'pixKey' | 'pixKeyType' | 'phone' | 'passwordHash' | 'googleSub'>>) {
    const next = { ...(await this.findById(id))!, ...changes };
    await this.db
      .prepare('UPDATE users SET name = ?, pix_key = ?, pix_key_type = ?, phone = ?, password_hash = ?, google_sub = ? WHERE id = ?')
      .bind(next.name, next.pixKey, next.pixKeyType, next.phone, next.passwordHash, next.googleSub, id)
      .run();
    return next;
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

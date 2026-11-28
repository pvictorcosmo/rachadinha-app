import type { LoginCodeRepository, UserRepository } from '../../application/ports/repositories.port';
import type { LoginCode, User } from '../../domain/entities';

type UserRow = { id: number; phone: string; name: string; pix_key: string | null; pix_key_type: User['pixKeyType']; created_at: string };

const toUser = (r: UserRow): User => ({ id: r.id, phone: r.phone, name: r.name, pixKey: r.pix_key, pixKeyType: r.pix_key_type, createdAt: r.created_at });

export class SqlUserRepository implements UserRepository {
  constructor(private readonly db: D1Database) {}

  async findById(id: number) {
    const row = await this.db.prepare('SELECT * FROM users WHERE id = ?').bind(id).first<UserRow>();
    return row ? toUser(row) : null;
  }

  async findByPhones(phones: string[]) {
    if (!phones.length) return null;
    const row = await this.db
      .prepare(`SELECT * FROM users WHERE phone IN (${phones.map(() => '?').join(',')}) LIMIT 1`)
      .bind(...phones)
      .first<UserRow>();
    return row ? toUser(row) : null;
  }

  async create(user: Omit<User, 'id'>) {
    const row = await this.db
      .prepare('INSERT INTO users (phone, name, pix_key, pix_key_type, created_at) VALUES (?, ?, ?, ?, ?) RETURNING *')
      .bind(user.phone, user.name, user.pixKey, user.pixKeyType, user.createdAt)
      .first<UserRow>();
    return toUser(row!);
  }

  async update(id: number, changes: Partial<Pick<User, 'name' | 'pixKey' | 'pixKeyType'>>) {
    const current = (await this.findById(id))!;
    const next = { ...current, ...changes };
    await this.db.prepare('UPDATE users SET name = ?, pix_key = ?, pix_key_type = ? WHERE id = ?').bind(next.name, next.pixKey, next.pixKeyType, id).run();
    return next;
  }
}

type CodeRow = { phone: string; code_hash: string; expires_at: string; attempts: number; sent_at: string };

export class SqlLoginCodeRepository implements LoginCodeRepository {
  constructor(private readonly db: D1Database) {}

  async find(phone: string): Promise<LoginCode | null> {
    const r = await this.db.prepare('SELECT * FROM login_codes WHERE phone = ?').bind(phone).first<CodeRow>();
    return r ? { phone: r.phone, codeHash: r.code_hash, expiresAt: r.expires_at, attempts: r.attempts, sentAt: r.sent_at } : null;
  }

  async save(code: LoginCode) {
    await this.db
      .prepare(
        `INSERT INTO login_codes (phone, code_hash, expires_at, attempts, sent_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(phone) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = excluded.attempts, sent_at = excluded.sent_at`,
      )
      .bind(code.phone, code.codeHash, code.expiresAt, code.attempts, code.sentAt)
      .run();
  }

  async countAttempt(phone: string) {
    await this.db.prepare('UPDATE login_codes SET attempts = attempts + 1 WHERE phone = ?').bind(phone).run();
  }

  async remove(phone: string) {
    await this.db.prepare('DELETE FROM login_codes WHERE phone = ?').bind(phone).run();
  }
}

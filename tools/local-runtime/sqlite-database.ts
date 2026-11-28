import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

/**
 * Local stand-in for the Cloudflare D1 binding, backed by Node's built-in SQLite.
 * Implements only the subset of the D1 API used by apps/api (prepare/bind/first/all/run/batch),
 * so the real SQL repositories and migrations run in tests and in the local server without workerd.
 */

type Param = unknown;

const toSqlite = (value: Param): SQLInputValue => {
  if (value === undefined || value === null) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  return value as SQLInputValue;
};

const plain = <T>(row: unknown) => (row ? ({ ...(row as object) } as T) : null);

class LocalStatement {
  constructor(
    private readonly db: DatabaseSync,
    readonly sql: string,
    readonly params: Param[] = [],
  ) {}

  bind(...params: Param[]) {
    return new LocalStatement(this.db, this.sql, params);
  }

  private prepared() {
    return this.db.prepare(this.sql);
  }

  async first<T = Record<string, unknown>>(): Promise<T | null> {
    return plain<T>(this.prepared().get(...this.params.map(toSqlite)));
  }

  async all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: true }> {
    return { results: this.prepared().all(...this.params.map(toSqlite)).map((r) => plain<T>(r)!), success: true };
  }

  async run() {
    const r = this.prepared().run(...this.params.map(toSqlite));
    return { success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
  }

  /** Used by batch(): executes synchronously inside the surrounding transaction. */
  runSync() {
    const stmt = this.prepared();
    const params = this.params.map(toSqlite);
    return /^\s*(select|with)|returning/i.test(this.sql) ? { results: stmt.all(...params) } : (stmt.run(...params), { results: [] });
  }
}

export class LocalSqliteDatabase {
  readonly db: DatabaseSync;

  constructor(path = ':memory:') {
    this.db = new DatabaseSync(path);
    this.db.exec('PRAGMA foreign_keys = ON;');
  }

  prepare(sql: string) {
    return new LocalStatement(this.db, sql);
  }

  /** Runs every statement in one transaction, like D1's batch. */
  async batch(statements: LocalStatement[]) {
    this.db.exec('BEGIN');
    try {
      const results = statements.map((s) => s.runSync());
      this.db.exec('COMMIT');
      return results;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  async exec(sql: string) {
    this.db.exec(sql);
  }

  /** Applies every migrations/*.sql file in order (tracked in a small table, like wrangler does). */
  applyMigrations(directory: string) {
    this.db.exec('CREATE TABLE IF NOT EXISTS local_migrations (name TEXT PRIMARY KEY)');
    const applied = new Set(this.db.prepare('SELECT name FROM local_migrations').all().map((r) => String((r as { name: string }).name)));
    for (const file of readdirSync(directory).filter((f) => f.endsWith('.sql')).sort()) {
      if (applied.has(file)) continue;
      this.db.exec(readFileSync(join(directory, file), 'utf8'));
      this.db.prepare('INSERT INTO local_migrations (name) VALUES (?)').run(file);
    }
    return this;
  }

  /** Typed as the Cloudflare binding for the composition root. */
  asD1(): D1Database {
    return this as unknown as D1Database;
  }
}

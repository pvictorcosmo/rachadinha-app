import type { ExpenseRepository, SettlementRepository } from '../../application/ports/repositories.port';
import type { Comment, Expense, NewExpense, Settlement } from '../../domain/entities';

type ExpenseRow = {
  id: number;
  group_id: number;
  description: string;
  amount_cents: number;
  quantity: number;
  unit_price_cents: number | null;
  category: string;
  spent_on: string;
  split_mode: Expense['splitMode'];
  everyone: number;
  source: Expense['source'];
  created_by_member: number;
  created_at: string;
  deleted_at: string | null;
};
type PartRow = { expense_id: number; member_id: number; cents?: number; value?: number };

const placeholders = (n: number) => Array.from({ length: n }, () => '?').join(',');

export class SqlExpenseRepository implements ExpenseRepository {
  constructor(private readonly db: D1Database) {}

  private async hydrate(rows: ExpenseRow[]): Promise<Expense[]> {
    if (!rows.length) return [];
    const ids = rows.map((r) => r.id);
    const [payers, participants] = await Promise.all([
      this.db.prepare(`SELECT * FROM expense_payers WHERE expense_id IN (${placeholders(ids.length)})`).bind(...ids).all<PartRow>(),
      this.db.prepare(`SELECT * FROM expense_participants WHERE expense_id IN (${placeholders(ids.length)}) ORDER BY member_id`).bind(...ids).all<PartRow>(),
    ]);
    return rows.map((r) => ({
      id: r.id,
      groupId: r.group_id,
      description: r.description,
      amountCents: r.amount_cents,
      quantity: r.quantity,
      unitPriceCents: r.unit_price_cents,
      category: r.category,
      spentOn: r.spent_on,
      splitMode: r.split_mode,
      everyone: !!r.everyone,
      source: r.source,
      createdByMember: r.created_by_member,
      createdAt: r.created_at,
      deletedAt: r.deleted_at,
      payers: payers.results.filter((p) => p.expense_id === r.id).map((p) => ({ memberId: p.member_id, cents: p.cents! })),
      participants: participants.results.filter((p) => p.expense_id === r.id).map((p) => ({ memberId: p.member_id, value: p.value! })),
    }));
  }

  async create(e: NewExpense) {
    const row = await this.db
      .prepare(
        `INSERT INTO expenses (group_id, description, amount_cents, quantity, unit_price_cents, category, spent_on, split_mode, everyone, source, created_by_member, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
      )
      .bind(e.groupId, e.description, e.amountCents, e.quantity, e.unitPriceCents, e.category, e.spentOn, e.splitMode, e.everyone ? 1 : 0, e.source, e.createdByMember, e.createdAt)
      .first<ExpenseRow>();
    const id = row!.id;
    await this.db.batch([
      ...e.payers.map((p) => this.db.prepare('INSERT INTO expense_payers (expense_id, member_id, cents) VALUES (?, ?, ?)').bind(id, p.memberId, p.cents)),
      ...e.participants.map((p) => this.db.prepare('INSERT INTO expense_participants (expense_id, member_id, value) VALUES (?, ?, ?)').bind(id, p.memberId, p.value)),
    ]);
    return (await this.hydrate([row!]))[0];
  }

  async update(e: Expense) {
    const results = await this.db.batch([
      this.db
        .prepare('UPDATE expenses SET description = ?, amount_cents = ?, quantity = ?, unit_price_cents = ?, category = ?, spent_on = ?, split_mode = ?, everyone = ? WHERE id = ? AND group_id = ? AND deleted_at IS NULL RETURNING id')
        .bind(e.description, e.amountCents, e.quantity, e.unitPriceCents, e.category, e.spentOn, e.splitMode, e.everyone ? 1 : 0, e.id, e.groupId),
      this.db.prepare('DELETE FROM expense_payers WHERE expense_id = ? AND EXISTS (SELECT 1 FROM expenses WHERE id = ? AND group_id = ? AND deleted_at IS NULL)').bind(e.id, e.id, e.groupId),
      this.db.prepare('DELETE FROM expense_participants WHERE expense_id = ? AND EXISTS (SELECT 1 FROM expenses WHERE id = ? AND group_id = ? AND deleted_at IS NULL)').bind(e.id, e.id, e.groupId),
      ...e.payers.map((p) => this.db.prepare('INSERT INTO expense_payers (expense_id, member_id, cents) SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM expenses WHERE id = ? AND group_id = ? AND deleted_at IS NULL)').bind(e.id, p.memberId, p.cents, e.id, e.groupId)),
      ...e.participants.map((p) => this.db.prepare('INSERT INTO expense_participants (expense_id, member_id, value) SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM expenses WHERE id = ? AND group_id = ? AND deleted_at IS NULL)').bind(e.id, p.memberId, p.value, e.id, e.groupId)),
    ]);
    return (results[0]?.meta?.changes ?? results[0]?.results?.length ?? 0) > 0;
  }

  async findById(id: number) {
    const row = await this.db.prepare('SELECT * FROM expenses WHERE id = ?').bind(id).first<ExpenseRow>();
    return row ? (await this.hydrate([row]))[0] : null;
  }

  async listByGroup(groupId: number) {
    const { results } = await this.db
      .prepare('SELECT * FROM expenses WHERE group_id = ? AND deleted_at IS NULL ORDER BY spent_on DESC, id DESC')
      .bind(groupId)
      .all<ExpenseRow>();
    return this.hydrate(results);
  }

  async countByGroup(groupId: number) {
    const r = await this.db.prepare('SELECT COUNT(*) AS n FROM expenses WHERE group_id = ? AND deleted_at IS NULL').bind(groupId).first<{ n: number }>();
    return r?.n ?? 0;
  }

  async softDelete(id: number, at: string) {
    const r = await this.db.prepare('UPDATE expenses SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL').bind(at, id).run();
    return (r.meta.changes ?? 0) > 0;
  }

  async lastCreatedBy(memberIds: number[], source: Expense['source']) {
    if (!memberIds.length) return null;
    const row = await this.db
      .prepare(`SELECT * FROM expenses WHERE created_by_member IN (${placeholders(memberIds.length)}) AND source = ? AND deleted_at IS NULL ORDER BY created_at DESC, id DESC LIMIT 1`)
      .bind(...memberIds, source)
      .first<ExpenseRow>();
    return row ? (await this.hydrate([row]))[0] : null;
  }

  async addComment(c: Omit<Comment, 'id'>) {
    const r = await this.db
      .prepare('INSERT INTO comments (expense_id, member_id, body, created_at) VALUES (?, ?, ?, ?) RETURNING id')
      .bind(c.expenseId, c.memberId, c.body, c.createdAt)
      .first<{ id: number }>();
    return { ...c, id: r!.id };
  }

  async comments(expenseId: number) {
    const { results } = await this.db
      .prepare('SELECT * FROM comments WHERE expense_id = ? ORDER BY id')
      .bind(expenseId)
      .all<{ id: number; expense_id: number; member_id: number; body: string; created_at: string }>();
    return results.map((r) => ({ id: r.id, expenseId: r.expense_id, memberId: r.member_id, body: r.body, createdAt: r.created_at }));
  }
}

type SettlementRow = {
  id: number;
  group_id: number;
  from_member: number;
  to_member: number;
  cents: number;
  method: Settlement['method'];
  created_by_member: number;
  created_at: string;
  deleted_at: string | null;
};

const toSettlement = (r: SettlementRow): Settlement => ({
  id: r.id,
  groupId: r.group_id,
  fromMember: r.from_member,
  toMember: r.to_member,
  cents: r.cents,
  method: r.method,
  createdByMember: r.created_by_member,
  createdAt: r.created_at,
  deletedAt: r.deleted_at,
});

export class SqlSettlementRepository implements SettlementRepository {
  constructor(private readonly db: D1Database) {}

  async create(s: Omit<Settlement, 'id' | 'deletedAt'>) {
    const r = await this.db
      .prepare('INSERT INTO settlements (group_id, from_member, to_member, cents, method, created_by_member, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *')
      .bind(s.groupId, s.fromMember, s.toMember, s.cents, s.method, s.createdByMember, s.createdAt)
      .first<SettlementRow>();
    return toSettlement(r!);
  }

  async listByGroup(groupId: number) {
    const { results } = await this.db
      .prepare('SELECT * FROM settlements WHERE group_id = ? AND deleted_at IS NULL ORDER BY id DESC')
      .bind(groupId)
      .all<SettlementRow>();
    return results.map(toSettlement);
  }
}

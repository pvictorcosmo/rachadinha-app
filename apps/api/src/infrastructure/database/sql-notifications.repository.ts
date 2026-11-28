import type { PushSubscriptionRepository, ReceiptRecord, ReceiptRepository } from '../../application/ports/repositories.port';

type ReceiptRow = { id: string; group_id: number; member_id: number; object_key: string; mime_type: string; created_at: string };
const mapReceipt = (row: ReceiptRow): ReceiptRecord => ({
  id: row.id,
  groupId: row.group_id,
  memberId: row.member_id,
  objectKey: row.object_key,
  mimeType: row.mime_type,
  createdAt: row.created_at,
});

export class SqlNotificationRepository implements PushSubscriptionRepository {
  constructor(private readonly db: D1Database) {}

  async save(userId: number, endpoint: string, subscription: string, updatedAt: string) {
    await this.db
      .prepare(
        'INSERT INTO push_subscriptions (endpoint, user_id, subscription_json, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, subscription_json = excluded.subscription_json, updated_at = excluded.updated_at',
      )
      .bind(endpoint, userId, subscription, updatedAt)
      .run();
  }

  async listForUser(userId: number) {
    const { results } = await this.db.prepare('SELECT endpoint, subscription_json FROM push_subscriptions WHERE user_id = ?').bind(userId).all<{ endpoint: string; subscription_json: string }>();
    return results.map((row) => ({ endpoint: row.endpoint, subscription: row.subscription_json }));
  }

  async remove(userId: number, endpoint: string) {
    await this.db.prepare('DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?').bind(userId, endpoint).run();
  }

  async removeEndpoint(endpoint: string) {
    await this.db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').bind(endpoint).run();
  }
}

export class SqlReceiptRepository implements ReceiptRepository {
  constructor(private readonly db: D1Database) {}

  async create(receipt: ReceiptRecord) {
    await this.db
      .prepare('INSERT INTO receipts (id, group_id, member_id, object_key, mime_type, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(receipt.id, receipt.groupId, receipt.memberId, receipt.objectKey, receipt.mimeType, receipt.createdAt)
      .run();
  }

  async find(id: string) {
    const row = await this.db.prepare('SELECT * FROM receipts WHERE id = ?').bind(id).first<ReceiptRow>();
    return row ? mapReceipt(row) : null;
  }

  async linkExpense(receiptId: string, expenseId: number) {
    await this.db.prepare('INSERT OR IGNORE INTO receipt_expenses (receipt_id, expense_id) VALUES (?, ?)').bind(receiptId, expenseId).run();
  }

  async forExpense(expenseId: number) {
    const row = await this.db
      .prepare('SELECT r.* FROM receipts r JOIN receipt_expenses re ON re.receipt_id = r.id WHERE re.expense_id = ? LIMIT 1')
      .bind(expenseId)
      .first<ReceiptRow>();
    return row ? mapReceipt(row) : null;
  }

  async delete(id: string) {
    const row = await this.find(id);
    if (!row) return null;
    await this.db.batch([
      this.db.prepare('DELETE FROM receipt_expenses WHERE receipt_id = ?').bind(id),
      this.db.prepare('DELETE FROM receipts WHERE id = ?').bind(id),
    ]);
    return row;
  }

  async listForGroup(groupId: number) {
    const { results } = await this.db.prepare('SELECT * FROM receipts WHERE group_id = ?').bind(groupId).all<ReceiptRow>();
    return results.map(mapReceipt);
  }

}

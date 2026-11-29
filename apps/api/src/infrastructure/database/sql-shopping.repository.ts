import type { ShoppingRepository } from '../../application/ports/repositories.port';
import type { ShoppingItem } from '../../domain/entities';

type Row = { id: number; group_id: number; name: string; added_by_member: number; created_at: string; bought_by_member: number | null; bought_at: string | null };
const toItem = (r: Row): ShoppingItem => ({
  id: r.id,
  groupId: r.group_id,
  name: r.name,
  addedByMember: r.added_by_member,
  createdAt: r.created_at,
  boughtByMember: r.bought_by_member,
  boughtAt: r.bought_at,
});

export class SqlShoppingRepository implements ShoppingRepository {
  constructor(private readonly db: D1Database) {}

  async list(groupId: number) {
    const { results } = await this.db
      .prepare('SELECT * FROM shopping_items WHERE group_id = ? ORDER BY bought_at IS NOT NULL, CASE WHEN bought_at IS NULL THEN id END ASC, bought_at DESC, id DESC')
      .bind(groupId)
      .all<Row>();
    return results.map(toItem);
  }

  async find(id: number) {
    const row = await this.db.prepare('SELECT * FROM shopping_items WHERE id = ?').bind(id).first<Row>();
    return row ? toItem(row) : null;
  }

  async add(item: Omit<ShoppingItem, 'id' | 'boughtByMember' | 'boughtAt'>) {
    const row = await this.db
      .prepare('INSERT INTO shopping_items (group_id, name, added_by_member, created_at) VALUES (?, ?, ?, ?) RETURNING *')
      .bind(item.groupId, item.name, item.addedByMember, item.createdAt)
      .first<Row>();
    return toItem(row!);
  }

  async setBought(id: number, memberId: number | null, at: string | null) {
    await this.db.prepare('UPDATE shopping_items SET bought_by_member = ?, bought_at = ? WHERE id = ?').bind(memberId, at, id).run();
  }

  async remove(id: number) {
    await this.db.prepare('DELETE FROM shopping_items WHERE id = ?').bind(id).run();
  }

  async removeBought(groupId: number) {
    const result = await this.db.prepare('DELETE FROM shopping_items WHERE group_id = ? AND bought_at IS NOT NULL').bind(groupId).run();
    return result.meta.changes ?? 0;
  }

  async countPending(groupId: number) {
    const row = await this.db.prepare('SELECT count(*) AS n FROM shopping_items WHERE group_id = ? AND bought_at IS NULL').bind(groupId).first<{ n: number }>();
    return row?.n ?? 0;
  }
}

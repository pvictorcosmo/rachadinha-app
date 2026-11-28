import type { ActivityRepository, BotStateRepository } from '../../application/ports/repositories.port';
import type { ActivityEntry } from '../../domain/entities';

type ActivityRow = { id: number; group_id: number; member_id: number | null; kind: ActivityEntry['kind']; data: string; created_at: string };

export class SqlActivityRepository implements ActivityRepository {
  constructor(private readonly db: D1Database) {}

  async add(entry: Omit<ActivityEntry, 'id'>) {
    await this.db
      .prepare('INSERT INTO activity (group_id, member_id, kind, data, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(entry.groupId, entry.memberId, entry.kind, JSON.stringify(entry.data), entry.createdAt)
      .run();
  }

  async listForGroups(groupIds: number[], limit: number) {
    if (!groupIds.length) return [];
    const { results } = await this.db
      .prepare(`SELECT * FROM activity WHERE group_id IN (${groupIds.map(() => '?').join(',')}) ORDER BY created_at DESC, id DESC LIMIT ?`)
      .bind(...groupIds, limit)
      .all<ActivityRow>();
    return results.map((r) => ({ id: r.id, groupId: r.group_id, memberId: r.member_id, kind: r.kind, data: JSON.parse(r.data), createdAt: r.created_at }));
  }

  async lastAt(groupId: number) {
    const r = await this.db.prepare('SELECT MAX(created_at) AS at FROM activity WHERE group_id = ?').bind(groupId).first<{ at: string | null }>();
    return r?.at ?? null;
  }
}

export class SqlBotStateRepository implements BotStateRepository {
  constructor(private readonly db: D1Database) {}

  async markProcessed(messageId: string, at: string) {
    const r = await this.db.prepare('INSERT OR IGNORE INTO bot_processed_messages (message_id, received_at) VALUES (?, ?)').bind(messageId, at).run();
    return (r.meta.changes ?? 0) > 0;
  }

  async savePending(userId: number, command: string, at: string) {
    const r = await this.db
      .prepare('INSERT INTO bot_pending_commands (user_id, command, created_at) VALUES (?, ?, ?) RETURNING id')
      .bind(userId, command, at)
      .first<{ id: number }>();
    return r!.id;
  }

  async takePending(id: number, userId: number, usedAt: string, createdAfter: string) {
    const r = await this.db
      .prepare('UPDATE bot_pending_commands SET used_at = ? WHERE id = ? AND user_id = ? AND used_at IS NULL AND created_at >= ? RETURNING command')
      .bind(usedAt, id, userId, createdAfter)
      .first<{ command: string }>();
    return r?.command ?? null;
  }
}

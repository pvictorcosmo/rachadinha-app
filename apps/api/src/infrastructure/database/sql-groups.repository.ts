import type { GroupRepository } from '../../application/ports/repositories.port';
import type { Group, Member } from '../../domain/entities';

type GroupRow = { id: number; name: string; invite_token: string; simplify_debts: number; photo: string | null; icon: string | null; created_by: number; created_at: string };
type MemberRow = { id: number; group_id: number; user_id: number | null; name: string; joined_at: string };

const toGroup = (r: GroupRow): Group => ({
  id: r.id,
  name: r.name,
  inviteToken: r.invite_token,
  simplifyDebts: !!r.simplify_debts,
  photo: r.photo ?? null,
  icon: r.icon ?? null,
  createdBy: r.created_by,
  createdAt: r.created_at,
});
const toMember = (r: MemberRow): Member => ({ id: r.id, groupId: r.group_id, userId: r.user_id, name: r.name, joinedAt: r.joined_at });

export class SqlGroupRepository implements GroupRepository {
  constructor(private readonly db: D1Database) {}

  async create(group: Omit<Group, 'id'>, members: Omit<Member, 'id' | 'groupId'>[]) {
    const row = await this.db
      .prepare('INSERT INTO expense_groups (name, invite_token, simplify_debts, created_by, created_at) VALUES (?, ?, ?, ?, ?) RETURNING *')
      .bind(group.name, group.inviteToken, group.simplifyDebts ? 1 : 0, group.createdBy, group.createdAt)
      .first<GroupRow>();
    const created = toGroup(row!);
    if (members.length) {
      await this.db.batch(
        members.map((m) => this.db.prepare('INSERT INTO members (group_id, user_id, name, joined_at) VALUES (?, ?, ?, ?)').bind(created.id, m.userId, m.name, m.joinedAt)),
      );
    }
    return created;
  }

  async findById(id: number) {
    const r = await this.db.prepare('SELECT * FROM expense_groups WHERE id = ?').bind(id).first<GroupRow>();
    return r ? toGroup(r) : null;
  }

  async findByInviteToken(token: string) {
    const r = await this.db.prepare('SELECT * FROM expense_groups WHERE invite_token = ?').bind(token).first<GroupRow>();
    return r ? toGroup(r) : null;
  }

  async update(id: number, changes: Partial<Pick<Group, 'name' | 'simplifyDebts' | 'photo' | 'icon'>>) {
    if (changes.photo !== undefined) await this.db.prepare('UPDATE expense_groups SET photo = ? WHERE id = ?').bind(changes.photo, id).run();
    if (changes.icon !== undefined) await this.db.prepare('UPDATE expense_groups SET icon = ? WHERE id = ?').bind(changes.icon, id).run();
    if (changes.name !== undefined) await this.db.prepare('UPDATE expense_groups SET name = ? WHERE id = ?').bind(changes.name, id).run();
    if (changes.simplifyDebts !== undefined)
      await this.db
        .prepare('UPDATE expense_groups SET simplify_debts = ? WHERE id = ?')
        .bind(changes.simplifyDebts ? 1 : 0, id)
        .run();
  }

  async deleteGroup(id: number) {
    await this.db.batch([
      this.db.prepare('DELETE FROM receipt_expenses WHERE receipt_id IN (SELECT id FROM receipts WHERE group_id = ?)').bind(id),
      this.db.prepare('DELETE FROM receipts WHERE group_id = ?').bind(id),
      this.db.prepare('DELETE FROM comments WHERE expense_id IN (SELECT id FROM expenses WHERE group_id = ?)').bind(id),
      this.db.prepare('DELETE FROM expense_payers WHERE expense_id IN (SELECT id FROM expenses WHERE group_id = ?)').bind(id),
      this.db.prepare('DELETE FROM expense_participants WHERE expense_id IN (SELECT id FROM expenses WHERE group_id = ?)').bind(id),
      this.db.prepare('DELETE FROM expenses WHERE group_id = ?').bind(id),
      this.db.prepare('DELETE FROM settlements WHERE group_id = ?').bind(id),
      this.db.prepare('DELETE FROM shopping_items WHERE group_id = ?').bind(id),
      this.db.prepare('DELETE FROM activity WHERE group_id = ?').bind(id),
      this.db.prepare('DELETE FROM members WHERE group_id = ?').bind(id),
      this.db.prepare('DELETE FROM push_subscriptions WHERE user_id IN (SELECT id FROM users WHERE guest_group_id = ?)').bind(id),
      this.db.prepare('DELETE FROM users WHERE guest_group_id = ?').bind(id),
      this.db.prepare('DELETE FROM expense_groups WHERE id = ?').bind(id),
    ]);
  }

  async leaveGroup(groupId: number, userId: number) {
    const result = await this.db.prepare('UPDATE members SET user_id = NULL WHERE group_id = ? AND user_id = ?').bind(groupId, userId).run();
    return (result.meta.changes ?? 0) > 0;
  }

  async members(groupId: number) {
    const { results } = await this.db.prepare('SELECT * FROM members WHERE group_id = ? ORDER BY id').bind(groupId).all<MemberRow>();
    return results.map(toMember);
  }

  async membershipsOf(userId: number) {
    const { results } = await this.db.prepare('SELECT * FROM members WHERE user_id = ? ORDER BY group_id DESC').bind(userId).all<MemberRow>();
    return results.map(toMember);
  }

  async addMember(member: Omit<Member, 'id'>) {
    const r = await this.db
      .prepare('INSERT INTO members (group_id, user_id, name, joined_at) VALUES (?, ?, ?, ?) RETURNING *')
      .bind(member.groupId, member.userId, member.name, member.joinedAt)
      .first<MemberRow>();
    return toMember(r!);
  }

  async claimMember(memberId: number, userId: number) {
    const r = await this.db.prepare('UPDATE members SET user_id = ? WHERE id = ? AND user_id IS NULL').bind(userId, memberId).run();
    return (r.meta.changes ?? 0) > 0;
  }
}

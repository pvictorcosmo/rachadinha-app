import { formatBRL, type ActivityItem } from '@rachadinha/shared';
import type { ActivityEntry, User } from '../../domain/entities';
import type { Dependencies } from '../ports/dependencies';

function describe(entry: ActivityEntry): string {
  const d = entry.data;
  const amount = d.amountCents ? ` · ${formatBRL(d.amountCents)}` : '';
  switch (entry.kind) {
    case 'expense_added':
      return `lançou ${d.description}${amount}`;
    case 'expense_edited':
      return `editou ${d.oldDescription && d.oldDescription !== d.description ? `“${d.oldDescription}” para “${d.description}”` : d.description}${d.oldAmountCents !== undefined && d.oldAmountCents !== d.amountCents ? ` · ${formatBRL(d.oldAmountCents)} → ${formatBRL(d.amountCents ?? 0)}` : ''}`;
    case 'expense_deleted':
      return `apagou ${d.description}${amount}`;
    case 'settlement_added':
      return `pagou ${d.toName ?? 'alguém'}${amount}`;
    case 'comment_added':
      return `comentou em ${d.description}`;
    case 'member_joined':
      return d.description ? `adicionou ${d.description}` : 'entrou no grupo';
    case 'group_created':
      return 'criou o grupo';
  }
}

/** The feed across every group of the user, newest first. */
export async function listActivity(deps: Dependencies, user: User, limit = 50): Promise<ActivityItem[]> {
  const memberships = (await deps.groups.membershipsOf(user.id)).filter((m) => user.guestGroupId === null || m.groupId === user.guestGroupId);
  if (!memberships.length) return [];
  const myMemberByGroup = new Map(memberships.map((m) => [m.groupId, m.id]));
  const entries = await deps.activity.listForGroups([...myMemberByGroup.keys()], limit);
  const groupNames = new Map<number, string>();
  const memberNames = new Map<number, string>();
  for (const groupId of myMemberByGroup.keys()) {
    const group = await deps.groups.findById(groupId);
    if (group) groupNames.set(groupId, group.name);
    for (const m of await deps.groups.members(groupId)) memberNames.set(m.id, m.name);
  }
  return entries.map((e) => {
    const mine = myMemberByGroup.get(e.groupId);
    const effect = e.data.effects && mine !== undefined ? (e.data.effects[String(mine)] ?? null) : null;
    return {
      id: e.id,
      groupId: e.groupId,
      groupName: groupNames.get(e.groupId) ?? '',
      kind: e.kind,
      actorName: e.memberId === mine ? 'Você' : (memberNames.get(e.memberId ?? -1) ?? 'Alguém'),
      text: describe(e),
      myEffectCents: effect,
      createdAt: e.createdAt,
    };
  });
}

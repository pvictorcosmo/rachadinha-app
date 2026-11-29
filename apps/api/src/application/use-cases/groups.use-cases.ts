import { photoUrl, type CreateGroupRequest, type FriendSummary, type GroupDetail, type HomeResponse, type InviteView } from '@rachadinha/shared';
import { conflict, forbidden, invalid, notFound, tooMany, unauthenticated } from '../../domain/domain-error';
import type { Member, User } from '../../domain/entities';
import { MESSAGES } from '../../domain/messages';
import type { Dependencies } from '../ports/dependencies';
import { createSessionToken } from './auth.use-cases';
import { effectOn, loadLedger } from './ledger.service';
import { cleanIcon } from './photos.use-cases';

const avatarOf = (u: User | null | undefined) => ({ avatarUrl: photoUrl(u?.avatarPhoto ?? null), avatarIcon: u?.avatarIcon ?? null });

const cleanName = (name: string) => name.trim().replace(/\s+/g, ' ').slice(0, 60);
const MIN_GUEST_PASSWORD_LENGTH = 8;
const MAX_GUEST_PASSWORD_LENGTH = 200;
const MAX_RECOVERY_FAILURES = 10;
const RECOVERY_WINDOW_MS = 15 * 60 * 1000;

export async function setGuestPassword(deps: Dependencies, user: User, password: string) {
  if (user.guestGroupId === null) throw invalid(MESSAGES.guestPasswordUnavailable, 'guestPasswordUnavailable');
  if (password.length < MIN_GUEST_PASSWORD_LENGTH || password.length > MAX_GUEST_PASSWORD_LENGTH) throw invalid(MESSAGES.passwordTooShort, 'password');
  const guestPasswordHash = await deps.hasher.hmac(deps.secrets.sessionSecret, `guest-password:${user.guestGroupId}:${password}`);
  const existing = await deps.users.findGuestByGroupAndPasswordHash(user.guestGroupId, guestPasswordHash);
  if (existing && existing.id !== user.id) throw conflict(MESSAGES.guestPasswordTaken, 'guestPasswordTaken');
  await deps.users.update(user.id, { guestPasswordHash });
}

export async function createGroup(deps: Dependencies, user: User, request: CreateGroupRequest) {
  if (user.guestGroupId !== null) throw invalid(MESSAGES.guestGroupOnly, 'guestGroupOnly');
  const name = cleanName(request.name ?? '');
  if (!name) throw invalid('Dê um nome para o grupo.', 'groupName');
  const now = deps.clock.now().toISOString();
  const others = [...new Set((request.memberNames ?? []).map(cleanName).filter(Boolean))].slice(0, 50);
  const group = await deps.groups.create(
    { name, inviteToken: deps.random.token(10), simplifyDebts: true, photo: null, icon: null, createdBy: user.id, createdAt: now },
    [{ userId: user.id, name: user.name, joinedAt: now }, ...others.map((n) => ({ userId: null, name: n, joinedAt: now }))],
  );
  const me = (await deps.groups.members(group.id)).find((m) => m.userId === user.id)!;
  await deps.activity.add({ groupId: group.id, memberId: me.id, kind: 'group_created', data: { description: name }, createdAt: now });
  return group;
}

export async function updateGroup(deps: Dependencies, user: User, groupId: number, changes: { name?: string; simplifyDebts?: boolean; icon?: string | null }) {
  const { group } = await loadLedger(deps, user, groupId);
  if (changes.name !== undefined && group.createdBy !== user.id) throw forbidden(MESSAGES.groupOwnerOnly, 'groupOwnerOnly');
  const name = changes.name === undefined ? undefined : cleanName(changes.name);
  if (name === '') throw invalid('Dê um nome para o grupo.', 'groupName');
  await deps.groups.update(groupId, {
    ...(name ? { name } : {}),
    ...(changes.simplifyDebts !== undefined ? { simplifyDebts: changes.simplifyDebts } : {}),
    ...(changes.icon !== undefined ? { icon: cleanIcon(changes.icon) } : {}),
  });
}

export async function deleteGroup(deps: Dependencies, user: User, groupId: number) {
  const { group } = await loadLedger(deps, user, groupId);
  if (group.createdBy !== user.id) throw forbidden(MESSAGES.groupOwnerOnly, 'groupOwnerOnly');
  const receipts = await deps.receipts.listForGroup(groupId);
  for (const receipt of receipts) await deps.receiptGateway.delete(receipt.objectKey);
  const photos = [group.photo];
  for (const m of await deps.groups.members(groupId)) {
    const guest = m.userId ? await deps.users.findById(m.userId) : null;
    if (guest?.guestGroupId === groupId) photos.push(guest.avatarPhoto);
  }
  await deps.groups.deleteGroup(groupId);
  for (const token of photos) if (token) await deps.photos.delete(token);
}

export async function leaveGroup(deps: Dependencies, user: User, groupId: number) {
  const { group } = await loadLedger(deps, user, groupId);
  if (group.createdBy === user.id) throw forbidden(MESSAGES.groupCreatorCannotLeave, 'groupCreatorCannotLeave');
  const left = await deps.groups.leaveGroup(groupId, user.id);
  if (!left) throw notFound(MESSAGES.groupNotFound, 'group');
  if (user.guestGroupId !== null) await deps.users.deleteGuest(user.id);
}

export async function addPlaceholderMember(deps: Dependencies, user: User, groupId: number, rawName: string): Promise<Member> {
  const ledger = await loadLedger(deps, user, groupId);
  const name = cleanName(rawName);
  if (!name) throw invalid('Diga o nome da pessoa.', 'memberName');
  const now = deps.clock.now().toISOString();
  const member = await deps.groups.addMember({ groupId, userId: null, name, joinedAt: now });
  await deps.activity.add({ groupId, memberId: ledger.me.id, kind: 'member_joined', data: { description: name }, createdAt: now });
  return member;
}

export async function groupDetail(deps: Dependencies, user: User, groupId: number): Promise<GroupDetail> {
  const ledger = await loadLedger(deps, user, groupId);
  const { group, members, me, expenses, settlements, balances } = ledger;
  const nameOf = new Map(members.map((m) => [m.id, m.id === me.id ? 'Você' : m.name]));
  const usersWithPix = new Set<number>();
  const memberUsers = new Map<number, User>();
  for (const m of members) {
    if (!m.userId) continue;
    const u = m.userId === user.id ? user : await deps.users.findById(m.userId);
    if (u) {
      memberUsers.set(m.id, u);
      if (u.pixKey) usersWithPix.add(m.id);
    }
  }
  return {
    id: group.id,
    name: group.name,
    imageUrl: photoUrl(group.photo),
    icon: group.icon,
    shoppingPendingCount: await deps.shopping.countPending(group.id),
    createdByMe: group.createdBy === user.id,
    inviteToken: group.inviteToken,
    simplifyDebts: group.simplifyDebts,
    meMemberId: me.id,
    myBalanceCents: balances.get(me.id) ?? 0,
    members: members.map((m) => ({
      id: m.id,
      name: m.name,
      isMe: m.id === me.id,
      hasAccount: m.userId !== null && memberUsers.get(m.id)?.guestGroupId === null,
      hasPixKey: usersWithPix.has(m.id),
      balanceCents: balances.get(m.id) ?? 0,
      ...avatarOf(memberUsers.get(m.id)),
    })),
    transfers: ledger.transfers.map((t) => ({ fromMemberId: t.fromMemberId, toMemberId: t.toMemberId, cents: t.cents })),
    directTransferCount: ledger.directTransferCount,
    expenses: expenses.map((e) => ({
      id: e.id,
      description: e.description,
      amountCents: e.amountCents,
      quantity: e.quantity,
      unitPriceCents: e.unitPriceCents,
      spentOn: e.spentOn,
      category: e.category,
      payerLabel: e.payers.length > 1 ? `${e.payers.length} pessoas` : (nameOf.get(e.payers[0]?.memberId) ?? '—'),
      everyone: e.everyone,
      splitMode: e.splitMode,
      source: e.source,
      myEffectCents: effectOn(e, me.id),
    })),
    settlements: settlements.map((s) => ({
      id: s.id,
      fromName: nameOf.get(s.fromMember) ?? '—',
      toName: nameOf.get(s.toMember) ?? '—',
      cents: s.cents,
      method: s.method,
      createdAt: s.createdAt,
    })),
    totals: {
      groupCents: expenses.reduce((s, e) => s + e.amountCents, 0),
      myShareCents: expenses.reduce((s, e) => s + (e.shares.find((x) => x.memberId === me.id)?.cents ?? 0), 0),
    },
  };
}

/** Home screen: balance per group and per person, across every group. */
export async function home(deps: Dependencies, user: User): Promise<HomeResponse> {
  const memberships = (await deps.groups.membershipsOf(user.id)).filter((m) => user.guestGroupId === null || m.groupId === user.guestGroupId);
  const groups: HomeResponse['groups'] = [];
  const friends = new Map<string, FriendSummary & { groups: Set<number> }>();
  for (const membership of memberships) {
    const ledger = await loadLedger(deps, user, membership.groupId);
    const myBalance = ledger.balances.get(ledger.me.id) ?? 0;
    groups.push({
      id: ledger.group.id,
      name: ledger.group.name,
      imageUrl: photoUrl(ledger.group.photo),
      icon: ledger.group.icon,
      memberCount: ledger.members.length,
      myBalanceCents: myBalance,
      lastActivity: await deps.activity.lastAt(ledger.group.id),
    });
    for (const t of ledger.transfers) {
      const involvesMe = t.fromMemberId === ledger.me.id || t.toMemberId === ledger.me.id;
      if (!involvesMe) continue;
      const otherId = t.fromMemberId === ledger.me.id ? t.toMemberId : t.fromMemberId;
      const other = ledger.members.find((m) => m.id === otherId)!;
      const key = other.userId ? `u${other.userId}` : `m${other.id}`;
      let entry = friends.get(key);
      if (!entry) {
        const otherUser = other.userId ? await deps.users.findById(other.userId) : null;
        entry = { key, name: other.name, balanceCents: 0, groupCount: 0, groups: new Set<number>(), ...avatarOf(otherUser) };
      }
      entry.balanceCents += t.toMemberId === ledger.me.id ? t.cents : -t.cents;
      entry.groups.add(ledger.group.id);
      entry.groupCount = entry.groups.size;
      friends.set(key, entry);
    }
  }
  groups.sort((a, b) => (b.lastActivity ?? '').localeCompare(a.lastActivity ?? ''));
  const owedToMe = groups.reduce((s, g) => s + Math.max(0, g.myBalanceCents), 0);
  const iOwe = groups.reduce((s, g) => s + Math.max(0, -g.myBalanceCents), 0);
  return {
    totals: { netCents: owedToMe - iOwe, owedToMeCents: owedToMe, iOweCents: iOwe },
    groups,
    friends: [...friends.values()]
      .filter((f) => f.balanceCents !== 0)
      .map(({ groups: _g, ...f }) => f)
      .sort((a, b) => Math.abs(b.balanceCents) - Math.abs(a.balanceCents)),
  };
}

export async function viewInvite(deps: Dependencies, user: User | null, token: string): Promise<InviteView> {
  const group = await deps.groups.findByInviteToken(token);
  if (!group) throw notFound(MESSAGES.inviteNotFound, 'invite');
  const members = await deps.groups.members(group.id);
  const creator = members.find((m) => m.userId === group.createdBy);
  return {
    groupId: group.id,
    groupName: group.name,
    groupImageUrl: photoUrl(group.photo),
    groupIcon: group.icon,
    invitedBy: creator?.name ?? '',
    expenseCount: await deps.expenses.countByGroup(group.id),
    members: await Promise.all(
      members.map(async (m) => {
        const memberUser = m.userId === null ? null : m.userId === user?.id ? user : await deps.users.findById(m.userId);
        return {
          id: m.id,
          name: m.name,
          hasAccount: memberUser !== null && memberUser.guestGroupId === null,
          claimed: m.userId !== null,
          ...avatarOf(memberUser),
        };
      }),
    ),
    alreadyMember: !!user && members.some((m) => m.userId === user.id),
  };
}

/** Joins through the invite link, either claiming a name already in the list or as someone new. */
export async function joinGroup(deps: Dependencies, user: User, token: string, choice: { memberId?: number; name?: string }) {
  const group = await deps.groups.findByInviteToken(token);
  if (!group) throw notFound(MESSAGES.inviteNotFound, 'invite');
  const members = await deps.groups.members(group.id);
  if (members.some((m) => m.userId === user.id)) return { groupId: group.id };
  if (user.guestGroupId !== null) throw invalid(MESSAGES.guestGroupOnly, 'guestGroupOnly');
  const now = deps.clock.now().toISOString();
  let memberId: number;
  if (choice.memberId) {
    const target = members.find((m) => m.id === choice.memberId);
    if (!target || target.userId !== null || !(await deps.groups.claimMember(target.id, user.id))) throw conflict(MESSAGES.memberTaken, 'memberTaken');
    memberId = target.id;
  } else {
    const member = await deps.groups.addMember({ groupId: group.id, userId: user.id, name: cleanName(choice.name || user.name), joinedAt: now });
    memberId = member.id;
  }
  await deps.activity.add({ groupId: group.id, memberId, kind: 'member_joined', data: {}, createdAt: now });
  return { groupId: group.id };
}

/** Creates a session tied to the invited group, without requiring an e-mail or password. */
export async function joinGroupAsGuest(deps: Dependencies, token: string, choice: { memberId?: number; name?: string; password?: string }) {
  const group = await deps.groups.findByInviteToken(token);
  if (!group) throw notFound(MESSAGES.inviteNotFound, 'invite');
  const members = await deps.groups.members(group.id);
  const target = choice.memberId ? members.find((m) => m.id === choice.memberId && m.userId === null) : null;
  if (choice.memberId && !target) throw conflict(MESSAGES.memberTaken, 'memberTaken');
  const name = cleanName(target?.name ?? choice.name ?? '');
  if (!name) throw invalid(MESSAGES.nameRequired, 'nameRequired');
  const password = choice.password ?? '';
  if (password.length < MIN_GUEST_PASSWORD_LENGTH || password.length > MAX_GUEST_PASSWORD_LENGTH) throw invalid(MESSAGES.passwordTooShort, 'password');
  const guestPasswordHash = await deps.hasher.hmac(deps.secrets.sessionSecret, `guest-password:${group.id}:${password}`);
  if (await deps.users.findGuestByGroupAndPasswordHash(group.id, guestPasswordHash)) throw conflict(MESSAGES.guestPasswordTaken, 'guestPasswordTaken');

  const user = await deps.users.create({
    name,
    email: `guest-${deps.random.token(24)}@guest.rachadinha.invalid`,
    passwordHash: null,
    googleSub: null,
    phone: null,
    pixKey: null,
    pixKeyType: null,
    guestGroupId: group.id,
    guestPasswordHash,
    createdAt: deps.clock.now().toISOString(),
  });
  const now = deps.clock.now().toISOString();
  let memberId: number;
  if (target) {
    if (!(await deps.groups.claimMember(target.id, user.id))) {
      await deps.users.deleteGuest(user.id);
      throw conflict(MESSAGES.memberTaken, 'memberTaken');
    }
    memberId = target.id;
  } else {
    try {
      memberId = (await deps.groups.addMember({ groupId: group.id, userId: user.id, name, joinedAt: now })).id;
    } catch (error) {
      await deps.users.deleteGuest(user.id);
      throw error;
    }
  }
  await deps.activity.add({ groupId: group.id, memberId, kind: 'member_joined', data: {}, createdAt: now });
  return { groupId: group.id, user, sessionToken: await createSessionToken(deps, user.id) };
}

/** Restores a guest session with the password they set for this group. */
export async function recoverGuestAccess(deps: Dependencies, token: string, password: string, clientIp: string) {
  const group = await deps.groups.findByInviteToken(token);
  if (!group) throw notFound(MESSAGES.inviteNotFound, 'invite');
  const key = `guest-recovery:${group.id}:${clientIp}`;
  const now = deps.clock.now();
  const attempts = await deps.loginAttempts.find(key);
  const windowOpen = attempts && now.getTime() - new Date(attempts.windowStart).getTime() < RECOVERY_WINDOW_MS;
  if (windowOpen && attempts.failures >= MAX_RECOVERY_FAILURES) throw tooMany(MESSAGES.loginTooMany, 'loginTooMany');

  const guestPasswordHash = await deps.hasher.hmac(deps.secrets.sessionSecret, `guest-password:${group.id}:${password}`);
  const user = await deps.users.findGuestByGroupAndPasswordHash(group.id, guestPasswordHash);
  if (!user) {
    await deps.loginAttempts.save({
      key,
      failures: windowOpen ? attempts.failures + 1 : 1,
      windowStart: windowOpen ? attempts.windowStart : now.toISOString(),
    });
    throw unauthenticated(MESSAGES.guestRecoveryInvalid, 'guestRecovery');
  }
  await deps.loginAttempts.remove(key);
  return { groupId: group.id, sessionToken: await createSessionToken(deps, user.id) };
}

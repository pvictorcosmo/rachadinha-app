import type { ActivityEntry, Comment, Expense, Group, LoginAttempts, Member, NewExpense, Settlement, ShoppingItem, User } from '../../domain/entities';

/** Driven ports: what the use cases need from storage. Implemented with D1 in infrastructure/database. */

export interface UserRepository {
  findById(id: number): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  findByGoogleSub(sub: string): Promise<User | null>;
  findGuestByGroupAndPasswordHash(groupId: number, passwordHash: string): Promise<User | null>;
  /** Matches any of the given phone forms (with or without the extra 9). Used by the WhatsApp bot. */
  findByPhones(phones: string[]): Promise<User | null>;
  create(user: Omit<User, 'id' | 'avatarPhoto' | 'avatarIcon'>): Promise<User>;
  update(id: number, changes: Partial<Pick<User, 'name' | 'email' | 'pixKey' | 'pixKeyType' | 'phone' | 'passwordHash' | 'googleSub' | 'guestGroupId' | 'guestPasswordHash' | 'avatarPhoto' | 'avatarIcon'>>): Promise<User>;
  deleteGuest(id: number): Promise<void>;
}

export interface LoginAttemptRepository {
  find(key: string): Promise<LoginAttempts | null>;
  save(attempts: LoginAttempts): Promise<void>;
  remove(key: string): Promise<void>;
}

export interface GroupRepository {
  create(group: Omit<Group, 'id'>, members: Omit<Member, 'id' | 'groupId'>[]): Promise<Group>;
  findById(id: number): Promise<Group | null>;
  findByInviteToken(token: string): Promise<Group | null>;
  update(id: number, changes: Partial<Pick<Group, 'name' | 'simplifyDebts' | 'photo' | 'icon'>>): Promise<void>;
  deleteGroup(id: number): Promise<void>;
  leaveGroup(groupId: number, userId: number): Promise<boolean>;
  members(groupId: number): Promise<Member[]>;
  /** Every membership of a user, newest group first. */
  membershipsOf(userId: number): Promise<Member[]>;
  addMember(member: Omit<Member, 'id'>): Promise<Member>;
  /** Links a name without account to a user. False if someone claimed it first. */
  claimMember(memberId: number, userId: number): Promise<boolean>;
}

export interface StoredPhoto {
  mimeType: string;
  /** Base64. */
  data: string;
}

export interface PhotoRepository {
  save(token: string, photo: StoredPhoto, createdAt: string): Promise<void>;
  find(token: string): Promise<StoredPhoto | null>;
  delete(token: string): Promise<void>;
}

export interface ExpenseRepository {
  create(expense: NewExpense): Promise<Expense>;
  update(expense: Expense): Promise<boolean>;
  findById(id: number): Promise<Expense | null>;
  /** Active (not deleted) expenses of a group, newest first. */
  listByGroup(groupId: number): Promise<Expense[]>;
  countByGroup(groupId: number): Promise<number>;
  softDelete(id: number, at: string): Promise<boolean>;
  /** The newest active expense this member created from a given source, for "desfazer". */
  lastCreatedBy(memberIds: number[], source: Expense['source']): Promise<Expense | null>;
  addComment(comment: Omit<Comment, 'id'>): Promise<Comment>;
  comments(expenseId: number): Promise<Comment[]>;
}

export interface ShoppingRepository {
  /** Items still to buy first (oldest first), then bought ones (newest first). */
  list(groupId: number): Promise<ShoppingItem[]>;
  find(id: number): Promise<ShoppingItem | null>;
  add(item: Omit<ShoppingItem, 'id' | 'boughtByMember' | 'boughtAt'>): Promise<ShoppingItem>;
  setBought(id: number, memberId: number | null, at: string | null): Promise<void>;
  remove(id: number): Promise<void>;
  removeBought(groupId: number): Promise<number>;
  countPending(groupId: number): Promise<number>;
}

export interface SettlementRepository {
  create(settlement: Omit<Settlement, 'id' | 'deletedAt'>): Promise<Settlement>;
  listByGroup(groupId: number): Promise<Settlement[]>;
}

export interface ActivityRepository {
  add(entry: Omit<ActivityEntry, 'id'>): Promise<void>;
  listForGroups(groupIds: number[], limit: number): Promise<ActivityEntry[]>;
  lastAt(groupId: number): Promise<string | null>;
}

export interface BotStateRepository {
  /** True the first time a message id is seen; false for WhatsApp's retries. */
  markProcessed(messageId: string, at: string): Promise<boolean>;
  savePending(userId: number, command: string, at: string): Promise<number>;
  /** Returns the command once (if created after `createdAfter`), then it is marked as used. */
  takePending(id: number, userId: number, usedAt: string, createdAfter: string): Promise<string | null>;
}

export interface PushSubscriptionRecord {
  endpoint: string;
  subscription: string;
}

export interface PushSubscriptionRepository {
  save(userId: number, endpoint: string, subscription: string, updatedAt: string): Promise<void>;
  listForUser(userId: number): Promise<PushSubscriptionRecord[]>;
  remove(userId: number, endpoint: string): Promise<void>;
  removeEndpoint(endpoint: string): Promise<void>;
}

export interface ReceiptRecord {
  id: string;
  groupId: number;
  memberId: number;
  objectKey: string;
  mimeType: string;
  createdAt: string;
}

export interface ReceiptRepository {
  create(receipt: ReceiptRecord): Promise<void>;
  find(id: string): Promise<ReceiptRecord | null>;
  linkExpense(receiptId: string, expenseId: number): Promise<void>;
  forExpense(expenseId: number): Promise<ReceiptRecord | null>;
  delete(id: string): Promise<ReceiptRecord | null>;
  listForGroup(groupId: number): Promise<ReceiptRecord[]>;
}

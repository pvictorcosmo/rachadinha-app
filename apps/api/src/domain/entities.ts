import type { PixKeyType, SplitMode } from '@rachadinha/shared';

/** Persistent records, as the application layer sees them. Money in cents, dates ISO (UTC). */

export interface User {
  id: number;
  name: string;
  /** Lower case. */
  email: string;
  passwordHash: string | null;
  googleSub: string | null;
  phone: string | null;
  pixKey: string | null;
  pixKeyType: PixKeyType | null;
  guestGroupId: number | null;
  guestPasswordHash: string | null;
  /** Token of the photo in the photos table. */
  avatarPhoto: string | null;
  avatarIcon: string | null;
  createdAt: string;
}

export interface LoginAttempts {
  key: string;
  failures: number;
  windowStart: string;
}

export interface Group {
  id: number;
  name: string;
  inviteToken: string;
  simplifyDebts: boolean;
  photo: string | null;
  icon: string | null;
  createdBy: number;
  createdAt: string;
}

export interface Member {
  id: number;
  groupId: number;
  userId: number | null;
  name: string;
  joinedAt: string;
}

export interface Expense {
  id: number;
  groupId: number;
  description: string;
  amountCents: number;
  quantity: number;
  unitPriceCents: number | null;
  category: string;
  spentOn: string;
  splitMode: SplitMode;
  /** "Todo o grupo": equal split among every member, recalculated when someone joins. */
  everyone: boolean;
  source: 'app' | 'whatsapp';
  createdByMember: number;
  createdAt: string;
  deletedAt: string | null;
  payers: { memberId: number; cents: number }[];
  participants: { memberId: number; value: number }[];
}

export type NewExpense = Omit<Expense, 'id' | 'deletedAt'>;

export interface ShoppingItem {
  id: number;
  groupId: number;
  name: string;
  addedByMember: number;
  createdAt: string;
  boughtByMember: number | null;
  boughtAt: string | null;
}

export interface Settlement {
  id: number;
  groupId: number;
  fromMember: number;
  toMember: number;
  cents: number;
  method: 'pix' | 'cash';
  createdByMember: number;
  createdAt: string;
  deletedAt: string | null;
}

export interface Comment {
  id: number;
  expenseId: number;
  memberId: number;
  body: string;
  createdAt: string;
}

export type ActivityKind = 'expense_added' | 'expense_edited' | 'expense_deleted' | 'settlement_added' | 'member_joined' | 'comment_added' | 'group_created';

export interface ActivityEntry {
  id: number;
  groupId: number;
  memberId: number | null;
  kind: ActivityKind;
  /** Free-form details; `effects` maps memberId → cents (+ receives, − pays) at the time it happened. */
  data: {
    description?: string;
    oldDescription?: string;
    amountCents?: number;
    oldAmountCents?: number;
    expenseId?: number;
    toName?: string;
    effects?: Record<string, number>;
  };
  createdAt: string;
}

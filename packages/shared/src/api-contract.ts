import type { PixKeyType } from './pix';
import type { SplitMode } from './split';

/**
 * JSON shapes exchanged between apps/web and apps/api. Money is always in cents.
 * From the viewer's point of view: positive balance = receives, negative = pays.
 */

export interface ApiError {
  message: string;
  code: string;
}

export interface UserView {
  id: number;
  name: string;
  phone: string;
  pixKey: string | null;
  pixKeyType: PixKeyType | null;
}

export interface MeResponse {
  user: UserView | null;
}

export interface RequestCodeRequest {
  phone: string;
}

export interface VerifyCodeRequest {
  phone: string;
  code: string;
  /** Required the first time (new account). */
  name?: string;
}

export interface VerifyCodeResponse {
  user: UserView;
}

export interface UpdateMeRequest {
  name?: string;
  pixKey?: string | null;
  pixKeyType?: PixKeyType | null;
}

export interface GroupSummary {
  id: number;
  name: string;
  memberCount: number;
  myBalanceCents: number;
  lastActivity: string | null;
}

/** One person across all groups you share (only people with an account are merged). */
export interface FriendSummary {
  key: string;
  name: string;
  balanceCents: number;
  groupCount: number;
}

export interface HomeResponse {
  totals: { netCents: number; owedToMeCents: number; iOweCents: number };
  groups: GroupSummary[];
  friends: FriendSummary[];
}

export interface CreateGroupRequest {
  name: string;
  /** People without an account yet; they claim their name through the invite link. */
  memberNames?: string[];
}

export interface MemberView {
  id: number;
  name: string;
  isMe: boolean;
  hasAccount: boolean;
  hasPixKey: boolean;
  balanceCents: number;
}

export interface TransferView {
  fromMemberId: number;
  toMemberId: number;
  cents: number;
}

export interface ExpenseListItem {
  id: number;
  description: string;
  amountCents: number;
  spentOn: string;
  category: string;
  payerLabel: string;
  everyone: boolean;
  splitMode: SplitMode;
  source: 'app' | 'whatsapp';
  /** What this expense does to the viewer's balance (+ receives, − pays). */
  myEffectCents: number;
}

export interface SettlementListItem {
  id: number;
  fromName: string;
  toName: string;
  cents: number;
  method: 'pix' | 'cash';
  createdAt: string;
}

export interface GroupDetail {
  id: number;
  name: string;
  inviteToken: string;
  simplifyDebts: boolean;
  meMemberId: number;
  myBalanceCents: number;
  members: MemberView[];
  /** Simplified or direct, following the group setting. */
  transfers: TransferView[];
  /** How many transfers there would be without simplification (to show "11 → 5"). */
  directTransferCount: number;
  expenses: ExpenseListItem[];
  settlements: SettlementListItem[];
  totals: { groupCents: number; myShareCents: number };
}

export interface CreateExpenseRequest {
  description: string;
  amountCents: number;
  spentOn?: string;
  category?: string;
  payers: { memberId: number; cents: number }[];
  splitMode: SplitMode;
  /** "Todo o grupo": split equally among every member, including people who join later. */
  everyone: boolean;
  participants: { memberId: number; value: number }[];
}

export interface ExpenseDetail {
  id: number;
  groupId: number;
  description: string;
  amountCents: number;
  spentOn: string;
  category: string;
  splitMode: SplitMode;
  everyone: boolean;
  source: 'app' | 'whatsapp';
  createdByName: string;
  createdAt: string;
  payers: { memberId: number; name: string; cents: number }[];
  shares: { memberId: number; name: string; cents: number; value: number }[];
  comments: { id: number; memberId: number; name: string; body: string; createdAt: string }[];
}

export interface CreateSettlementRequest {
  fromMemberId: number;
  toMemberId: number;
  amountCents: number;
  method: 'pix' | 'cash';
}

export interface PixResponse {
  copyPaste: string;
  receiverName: string;
  key: string;
  amountCents: number;
}

export interface InviteView {
  groupId: number;
  groupName: string;
  invitedBy: string;
  expenseCount: number;
  members: { id: number; name: string; hasAccount: boolean }[];
  alreadyMember: boolean;
}

export interface JoinGroupRequest {
  /** Claim an existing name in the list… */
  memberId?: number;
  /** …or join as someone new. */
  name?: string;
}

export interface ActivityItem {
  id: number;
  groupId: number;
  groupName: string;
  kind: 'expense_added' | 'expense_deleted' | 'settlement_added' | 'member_joined' | 'comment_added' | 'group_created';
  actorName: string;
  text: string;
  /** Effect on the viewer, when it is about money. */
  myEffectCents: number | null;
  createdAt: string;
}

export const CATEGORIES = ['geral', 'mercado', 'contas', 'moradia', 'comida fora', 'transporte', 'lazer', 'viagem', 'limpeza'] as const;

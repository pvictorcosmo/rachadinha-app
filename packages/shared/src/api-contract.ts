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
  email: string;
  /** Only used by the WhatsApp bot (optional, off in the first version). */
  phone: string | null;
  pixKey: string | null;
  pixKeyType: PixKeyType | null;
  hasPassword: boolean;
  isGuest: boolean;
  /** Photo first, then icon, then initials. */
  avatarUrl: string | null;
  avatarIcon: string | null;
}

export interface MeResponse {
  user: UserView | null;
}

/** Which ways to log in are available on this deployment. */
export interface AuthOptions {
  google: boolean;
  whatsappBot: boolean;
}

export interface SignupRequest {
  name: string;
  email: string;
  password: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthResponse {
  user: UserView;
}

export interface ChangePasswordRequest {
  /** Required when the account already has a password. */
  currentPassword?: string;
  newPassword: string;
}

export interface UpdateMeRequest {
  name?: string;
  pixKey?: string | null;
  pixKeyType?: PixKeyType | null;
  phone?: string | null;
  /** One icon, or null to go back to the initials. */
  avatarIcon?: string | null;
}

export interface GroupSummary {
  id: number;
  name: string;
  imageUrl: string | null;
  icon: string | null;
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
  avatarUrl: string | null;
  avatarIcon: string | null;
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
  avatarUrl: string | null;
  avatarIcon: string | null;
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
  quantity: number;
  unitPriceCents: number | null;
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

/** Change a group: name (creator only), simplification, icon (any member). */
export interface UpdateGroupRequest {
  name?: string;
  simplifyDebts?: boolean;
  icon?: string | null;
}

export interface PhotoResponse {
  url: string | null;
}

/** Lista de compras: one thing someone remembered the group needs. */
export interface ShoppingItemView {
  id: number;
  name: string;
  addedByName: string;
  addedByMe: boolean;
  createdAt: string;
  /** Null while nobody bought it. */
  bought: { byName: string; byMe: boolean; at: string } | null;
}

export interface ShoppingListResponse {
  items: ShoppingItemView[];
  pendingCount: number;
}

export interface GroupDetail {
  id: number;
  name: string;
  /** Items in the lista de compras nobody bought yet. */
  shoppingPendingCount: number;
  imageUrl: string | null;
  icon: string | null;
  createdByMe: boolean;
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
  /** Total quantity of items. Defaults to one for older clients and existing flows. */
  quantity?: number;
  /** Set when amountCents is derived from an explicitly entered unit price. */
  unitPriceCents?: number | null;
  spentOn?: string;
  category?: string;
  payers: { memberId: number; cents: number }[];
  splitMode: SplitMode;
  /** "Todo o grupo": split equally among every member, including people who join later. */
  everyone: boolean;
  participants: { memberId: number; value: number }[];
  receiptId?: string;
}

export interface AvatarView {
  avatarUrl: string | null;
  avatarIcon: string | null;
}

export interface ExpenseDetail {
  id: number;
  /** Photo or icon of each member who has one, by member id. */
  avatars: Record<number, AvatarView>;
  groupId: number;
  description: string;
  amountCents: number;
  quantity: number;
  unitPriceCents: number | null;
  spentOn: string;
  category: string;
  splitMode: SplitMode;
  everyone: boolean;
  receiptId?: string;
  source: 'app' | 'whatsapp';
  createdByName: string;
  createdAt: string;
  payers: { memberId: number; name: string; cents: number }[];
  shares: { memberId: number; name: string; cents: number; value: number }[];
  comments: { id: number; memberId: number; name: string; body: string; createdAt: string }[];
}

export interface ReceiptItem {
  description: string;
  amountCents: number;
  category: string;
  confidence: number;
}

export interface ReceiptExtractionResponse {
  receiptId: string;
  items: ReceiptItem[];
}

export interface ExpenseDraftResponse {
  description: string;
  /** Total amount, including quantity when the text gives a per-unit price. */
  amountCents: number | null;
  quantity: number;
  unitPriceCents: number | null;
  category: string;
  payerMemberIds: number[];
  participantMemberIds: number[] | null;
  everyone: boolean;
  confidence: number;
  note: string | null;
  /** "rules": understood instantly without AI (simple text); "ai": interpreted by the model. */
  source?: 'rules' | 'ai';
}

export interface BalanceExplanationResponse {
  balanceCents: number;
  explanation: string;
  /** "rules" when the explanation was written from the numbers (AI off or unreliable). */
  source?: 'rules' | 'ai';
  expenses: { id: number; description: string; spentOn: string; amountCents: number; effectCents: number }[];
  totals: {
    expenseEffectCents: number;
    paymentsMadeCents: number;
    paymentsReceivedCents: number;
  };
}

export interface ReminderResponse {
  emailSent: boolean;
  pushSent: number;
  warnings: string[];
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
  groupImageUrl: string | null;
  groupIcon: string | null;
  invitedBy: string;
  expenseCount: number;
  members: { id: number; name: string; hasAccount: boolean; claimed: boolean; avatarUrl: string | null; avatarIcon: string | null }[];
  alreadyMember: boolean;
}

export interface JoinGroupRequest {
  /** Claim an existing name in the list… */
  memberId?: number;
  /** …or join as someone new. */
  name?: string;
  /** Guest-only password used to recover this group access. */
  password?: string;
}

export interface ActivityItem {
  id: number;
  groupId: number;
  groupName: string;
  kind: 'expense_added' | 'expense_edited' | 'expense_deleted' | 'settlement_added' | 'member_joined' | 'comment_added' | 'group_created';
  actorName: string;
  text: string;
  /** Effect on the viewer, when it is about money. */
  myEffectCents: number | null;
  createdAt: string;
}

export const CATEGORIES = ['geral', 'mercado', 'contas', 'moradia', 'comida fora', 'transporte', 'lazer', 'viagem', 'limpeza'] as const;

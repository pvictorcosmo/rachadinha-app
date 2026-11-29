import type {
  ActivityRepository,
  BotStateRepository,
  ExpenseRepository,
  GroupRepository,
  LoginAttemptRepository,
  PhotoRepository,
  PushSubscriptionRepository,
  ReceiptRepository,
  SettlementRepository,
  ShoppingRepository,
  UserRepository,
} from './repositories.port';
import type { ExpenseDraftResponse, ReceiptItem } from '@rachadinha/shared';
import type { WhatsAppGateway } from './whatsapp.port';

export interface Hasher {
  sha256(text: string): Promise<string>;
  hmac(secret: string, message: string): Promise<string>;
  safeEqual(a: string, b: string): Promise<boolean>;
}

/** Password hashing (PBKDF2 in Web Crypto). */
export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(password: string, stored: string): Promise<boolean>;
}

/** "Entrar com Google" (OAuth 2.0 / OpenID Connect). */
export interface GoogleProfile {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
}

export interface GoogleOAuth {
  authorizationUrl(state: string, redirectUri: string): string;
  /** Exchanges the code Google sent back for the person's verified profile. */
  exchangeCode(code: string, redirectUri: string): Promise<GoogleProfile>;
}

export interface Clock {
  now(): Date;
}

export interface Secrets {
  sessionSecret: string;
  siteUrl: string;
  whatsappVerifyToken: string;
  whatsappAppSecret: string;
  /** Names of the approved WhatsApp templates (see docs/04-WHATSAPP.md). */
  templates: { expenseNotice: string };
  resendApiKey: string;
  resendFromEmail: string;
  vapidPublicKey: string;
  vapidPrivateKey: string;
  vapidSubject: string;
}

export interface NotificationGateway {
  sendEmail(to: string, subject: string, text: string): Promise<void>;
  sendPush(subscription: { endpoint: string; expirationTime: number | null; keys: { p256dh: string; auth: string } }, data: Record<string, string>): Promise<number>;
}

export interface ReceiptGateway {
  store(key: string, bytes: Uint8Array, mimeType: string): Promise<void>;
  read(key: string): Promise<{ body: ReadableStream; mimeType: string } | null>;
  delete(key: string): Promise<void>;
  extract(bytes: Uint8Array, mimeType: string, details?: { bytes: Uint8Array; mimeType: string }[]): Promise<ReceiptItem[]>;
}

export interface AiAssistantGateway {
  draftExpense(
    text: string,
    members: { id: number; name: string }[],
    meMemberId: number,
  ): Promise<ExpenseDraftResponse>;
  explainBalance(facts: {
    balanceCents: number;
    expenseEffectCents: number;
    paymentsMadeCents: number;
    paymentsReceivedCents: number;
    expenses: { description: string; spentOn: string; amountCents: number; effectCents: number }[];
  }): Promise<string>;
}

/** Everything a use case can touch. Built in infrastructure/container.ts; replaced piece by piece in tests. */
export interface Dependencies {
  users: UserRepository;
  loginAttempts: LoginAttemptRepository;
  groups: GroupRepository;
  expenses: ExpenseRepository;
  settlements: SettlementRepository;
  activity: ActivityRepository;
  botState: BotStateRepository;
  pushSubscriptions: PushSubscriptionRepository;
  receipts: ReceiptRepository;
  photos: PhotoRepository;
  shopping: ShoppingRepository;
  notifications: NotificationGateway;
  receiptGateway: ReceiptGateway;
  aiAssistant: AiAssistantGateway;
  whatsapp: WhatsAppGateway;
  hasher: Hasher;
  passwords: PasswordHasher;
  /** Null when GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are not set. */
  google: GoogleOAuth | null;
  /** True when the WhatsApp Cloud API is configured (the bot is off otherwise). */
  whatsappEnabled: boolean;
  clock: Clock;
  secrets: Secrets;
  /** Random tokens (invite links, codes). Injected so tests are predictable. */
  random: { token(length: number): string; digits(length: number): string };
}

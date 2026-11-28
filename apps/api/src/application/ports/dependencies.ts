import type {
  ActivityRepository,
  BotStateRepository,
  ExpenseRepository,
  GroupRepository,
  LoginCodeRepository,
  SettlementRepository,
  UserRepository,
} from './repositories.port';
import type { WhatsAppGateway } from './whatsapp.port';

export interface Hasher {
  sha256(text: string): Promise<string>;
  hmac(secret: string, message: string): Promise<string>;
  safeEqual(a: string, b: string): Promise<boolean>;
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
  templates: { loginCode: string; expenseNotice: string };
}

/** Everything a use case can touch. Built in infrastructure/container.ts; replaced piece by piece in tests. */
export interface Dependencies {
  users: UserRepository;
  loginCodes: LoginCodeRepository;
  groups: GroupRepository;
  expenses: ExpenseRepository;
  settlements: SettlementRepository;
  activity: ActivityRepository;
  botState: BotStateRepository;
  whatsapp: WhatsAppGateway;
  hasher: Hasher;
  clock: Clock;
  secrets: Secrets;
  /** Random tokens (invite links, codes). Injected so tests are predictable. */
  random: { token(length: number): string; digits(length: number): string };
}

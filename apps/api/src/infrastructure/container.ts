import type { Dependencies } from '../application/ports/dependencies';
import type { WhatsAppGateway } from '../application/ports/whatsapp.port';
import { WebCryptoHasher } from './crypto/web-crypto-hasher';
import { SqlActivityRepository, SqlBotStateRepository } from './database/sql-activity.repository';
import { SqlExpenseRepository, SqlSettlementRepository } from './database/sql-expenses.repository';
import { SqlGroupRepository } from './database/sql-groups.repository';
import { SqlPhotoRepository } from './database/sql-photos.repository';
import { SqlShoppingRepository } from './database/sql-shopping.repository';
import { SqlLoginAttemptRepository, SqlUserRepository } from './database/sql-users.repository';
import { Pbkdf2PasswordHasher } from './crypto/pbkdf2-password-hasher';
import { GoogleOAuthClient } from './oauth/google-oauth';
import { CloudWhatsAppGateway } from './whatsapp/cloud-whatsapp.gateway';
import { RecordingWhatsAppGateway } from './whatsapp/recording-whatsapp.gateway';
import { SqlNotificationRepository, SqlReceiptRepository } from './database/sql-notifications.repository';
import { CloudflareNotificationGateway } from './notifications/cloudflare-notification.gateway';
import { CloudflareReceiptGateway } from './receipts/cloudflare-receipt.gateway';
import { CloudflareAiAssistantGateway } from './ai/cloudflare-ai-assistant.gateway';

/**
 * Cloudflare bindings and secrets (see wrangler.toml).
 * Only DATABASE is required: without SESSION_SECRET the app creates its own key (session-secret.ts). Google login turns on with GOOGLE_CLIENT_ID and
 * GOOGLE_CLIENT_SECRET; the WhatsApp bot with the WHATSAPP_* values (docs/04-WHATSAPP.md).
 */
export interface CloudflareEnv {
  DATABASE: D1Database;
  RECEIPTS?: R2Bucket;
  AI?: Ai;
  SESSION_SECRET?: string;
  SITE_URL?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  WHATSAPP_ACCESS_TOKEN?: string;
  /** Any string you choose; Meta sends it back when you register the webhook. */
  WHATSAPP_VERIFY_TOKEN?: string;
  /** "App secret" of the Meta app; signs every webhook call (X-Hub-Signature-256). */
  WHATSAPP_APP_SECRET?: string;
  WHATSAPP_API_VERSION?: string;
  WHATSAPP_TEMPLATE_EXPENSE?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  /** Test-only: fixed ISO "now". */
  FIXED_NOW?: string;
}

const TOKEN_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

export const cryptoRandom = {
  token(length: number) {
    const bytes = crypto.getRandomValues(new Uint8Array(length));
    return [...bytes].map((b) => TOKEN_ALPHABET[b % TOKEN_ALPHABET.length]).join('');
  },
  digits(length: number) {
    const values = crypto.getRandomValues(new Uint32Array(length));
    return [...values].map((v) => String(v % 10)).join('');
  },
};

let localGateway: RecordingWhatsAppGateway | undefined;

function whatsappGateway(env: CloudflareEnv): WhatsAppGateway {
  if (env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID) {
    return new CloudWhatsAppGateway({
      phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID,
      accessToken: env.WHATSAPP_ACCESS_TOKEN,
      apiVersion: env.WHATSAPP_API_VERSION || 'v23.0',
      templateLanguage: 'pt_BR',
    });
  }
  localGateway ??= new RecordingWhatsAppGateway(true);
  return localGateway;
}

/** Composition root: wires the concrete adapters into the application ports. */
export function createDependencies(env: CloudflareEnv): Dependencies {
  const db = env.DATABASE;
  return {
    users: new SqlUserRepository(db),
    loginAttempts: new SqlLoginAttemptRepository(db),
    groups: new SqlGroupRepository(db),
    expenses: new SqlExpenseRepository(db),
    settlements: new SqlSettlementRepository(db),
    activity: new SqlActivityRepository(db),
    botState: new SqlBotStateRepository(db),
    pushSubscriptions: new SqlNotificationRepository(db),
    receipts: new SqlReceiptRepository(db),
    photos: new SqlPhotoRepository(db),
    shopping: new SqlShoppingRepository(db),
    notifications: new CloudflareNotificationGateway({
      resendApiKey: env.RESEND_API_KEY ?? '',
      resendFromEmail: env.RESEND_FROM_EMAIL ?? '',
      publicKey: env.VAPID_PUBLIC_KEY ?? '',
      privateKey: env.VAPID_PRIVATE_KEY ?? '',
      subject: env.VAPID_SUBJECT ?? 'mailto:suporte@rachadinha.app',
    }),
    receiptGateway: new CloudflareReceiptGateway(env.RECEIPTS, env.AI),
    aiAssistant: new CloudflareAiAssistantGateway(env.AI),
    whatsapp: whatsappGateway(env),
    hasher: new WebCryptoHasher(),
    passwords: new Pbkdf2PasswordHasher(),
    google: env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? new GoogleOAuthClient(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET) : null,
    whatsappEnabled: !!(env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID),
    clock: { now: () => (env.FIXED_NOW ? new Date(env.FIXED_NOW) : new Date()) },
    random: cryptoRandom,
    secrets: {
      sessionSecret: env.SESSION_SECRET ?? '',
      siteUrl: (env.SITE_URL || 'https://rachadinha.pages.dev').replace(/\/$/, ''),
      whatsappVerifyToken: env.WHATSAPP_VERIFY_TOKEN ?? '',
      whatsappAppSecret: env.WHATSAPP_APP_SECRET ?? '',
      templates: { expenseNotice: env.WHATSAPP_TEMPLATE_EXPENSE || 'despesa_lancada' },
      resendApiKey: env.RESEND_API_KEY ?? '',
      resendFromEmail: env.RESEND_FROM_EMAIL ?? '',
      vapidPublicKey: env.VAPID_PUBLIC_KEY ?? '',
      vapidPrivateKey: env.VAPID_PRIVATE_KEY ?? '',
      vapidSubject: env.VAPID_SUBJECT ?? 'mailto:suporte@rachadinha.app',
    },
  };
}

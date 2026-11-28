import type { Dependencies } from '../application/ports/dependencies';
import type { WhatsAppGateway } from '../application/ports/whatsapp.port';
import { WebCryptoHasher } from './crypto/web-crypto-hasher';
import { SqlActivityRepository, SqlBotStateRepository } from './database/sql-activity.repository';
import { SqlExpenseRepository, SqlSettlementRepository } from './database/sql-expenses.repository';
import { SqlGroupRepository } from './database/sql-groups.repository';
import { SqlLoginCodeRepository, SqlUserRepository } from './database/sql-users.repository';
import { CloudWhatsAppGateway } from './whatsapp/cloud-whatsapp.gateway';
import { RecordingWhatsAppGateway } from './whatsapp/recording-whatsapp.gateway';

/**
 * Cloudflare bindings and secrets (see wrangler.toml and docs/04-WHATSAPP.md).
 * Without WHATSAPP_ACCESS_TOKEN the app runs with a gateway that only prints messages (local dev).
 */
export interface CloudflareEnv {
  DATABASE: D1Database;
  SESSION_SECRET: string;
  SITE_URL?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  WHATSAPP_ACCESS_TOKEN?: string;
  /** Any string you choose; Meta sends it back when you register the webhook. */
  WHATSAPP_VERIFY_TOKEN?: string;
  /** "App secret" of the Meta app; signs every webhook call (X-Hub-Signature-256). */
  WHATSAPP_APP_SECRET?: string;
  WHATSAPP_API_VERSION?: string;
  WHATSAPP_TEMPLATE_LOGIN?: string;
  WHATSAPP_TEMPLATE_EXPENSE?: string;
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
    loginCodes: new SqlLoginCodeRepository(db),
    groups: new SqlGroupRepository(db),
    expenses: new SqlExpenseRepository(db),
    settlements: new SqlSettlementRepository(db),
    activity: new SqlActivityRepository(db),
    botState: new SqlBotStateRepository(db),
    whatsapp: whatsappGateway(env),
    hasher: new WebCryptoHasher(),
    clock: { now: () => (env.FIXED_NOW ? new Date(env.FIXED_NOW) : new Date()) },
    random: cryptoRandom,
    secrets: {
      sessionSecret: env.SESSION_SECRET ?? '',
      siteUrl: (env.SITE_URL || 'https://rachadinha.pages.dev').replace(/\/$/, ''),
      whatsappVerifyToken: env.WHATSAPP_VERIFY_TOKEN ?? '',
      whatsappAppSecret: env.WHATSAPP_APP_SECRET ?? '',
      templates: {
        loginCode: env.WHATSAPP_TEMPLATE_LOGIN || 'codigo_de_acesso',
        expenseNotice: env.WHATSAPP_TEMPLATE_EXPENSE || 'despesa_lancada',
      },
    },
  };
}

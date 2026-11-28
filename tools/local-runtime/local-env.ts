import { resolve } from 'node:path';
import type { CloudflareEnv } from '@rachadinha/api';
import { LocalSqliteDatabase } from './sqlite-database';

export const MIGRATIONS_DIR = resolve(import.meta.dirname, '../../migrations');

/** Secret the local server and the bot simulator share to sign fake webhook calls. */
export const LOCAL_APP_SECRET = 'local-app-secret';

/** A complete set of bindings for running the API in Node (tests and the local server). */
export function createLocalEnv(options: { databasePath?: string; vars?: Partial<CloudflareEnv> } = {}) {
  const database = new LocalSqliteDatabase(options.databasePath).applyMigrations(MIGRATIONS_DIR);
  const env: CloudflareEnv = {
    DATABASE: database.asD1(),
    SESSION_SECRET: 'local-session-secret',
    SITE_URL: 'http://localhost:5173',
    WHATSAPP_VERIFY_TOKEN: 'local-verify-token',
    WHATSAPP_APP_SECRET: LOCAL_APP_SECRET,
    ...options.vars,
  };
  return { env, database };
}

/** Signs a webhook body the way Meta does (X-Hub-Signature-256). */
export async function signWebhook(body: string, secret = LOCAL_APP_SECRET) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
  return `sha256=${[...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}

/** A minimal Meta webhook payload with one incoming message. */
export function webhookPayload(message: { id: string; from: string; text?: string; replyId?: string; type?: string }) {
  const m = message.replyId
    ? { id: message.id, from: message.from, type: 'interactive', interactive: { type: 'button_reply', button_reply: { id: message.replyId, title: '' } } }
    : message.type && message.type !== 'text'
      ? { id: message.id, from: message.from, type: message.type }
      : { id: message.id, from: message.from, type: 'text', text: { body: message.text ?? '' } };
  return { object: 'whatsapp_business_account', entry: [{ id: '0', changes: [{ field: 'messages', value: { messaging_product: 'whatsapp', messages: [m] } }] }] };
}

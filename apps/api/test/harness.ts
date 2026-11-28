import { createLocalEnv, signWebhook, webhookPayload } from '../../../tools/local-runtime/local-env';
import type { AiAssistantGateway, GoogleOAuth, NotificationGateway, ReceiptGateway } from '../src/application/ports/dependencies';
import { createApi } from '../src/http/app';
import { Pbkdf2PasswordHasher } from '../src/infrastructure/crypto/pbkdf2-password-hasher';
import { createDependencies } from '../src/infrastructure/container';
import { RecordingWhatsAppGateway } from '../src/infrastructure/whatsapp/recording-whatsapp.gateway';

/**
 * Runs the real API in-process: real routes, use cases, SQL and migrations on Node's SQLite,
 * with a WhatsApp gateway that records what would have been sent.
 */
export function createHarness(options: {
  google?: GoogleOAuth;
  notifications?: NotificationGateway;
  receiptGateway?: ReceiptGateway;
  aiAssistant?: AiAssistantGateway;
  vars?: Partial<import('../src/infrastructure/container').CloudflareEnv>;
} = {}) {
  const { env, database } = createLocalEnv({ vars: options.vars });
  const whatsapp = new RecordingWhatsAppGateway();
  let now: string | undefined;
  // Fewer PBKDF2 rounds keep the tests fast; production uses 100 000.
  const passwords = new Pbkdf2PasswordHasher(1000);
  const api = createApi((bindings) => ({
    ...createDependencies({ ...bindings, FIXED_NOW: now }),
    ...(options.notifications ? { notifications: options.notifications } : {}),
    ...(options.receiptGateway ? { receiptGateway: options.receiptGateway } : {}),
    ...(options.aiAssistant ? { aiAssistant: options.aiAssistant } : {}),
    whatsapp,
    passwords,
    google: options.google ?? null,
    whatsappEnabled: true,
  }));
  let messageSeq = 0;

  async function call<T = any>(path: string, options: { method?: string; json?: unknown; form?: FormData; cookie?: string; headers?: Record<string, string>; body?: string } = {}) {
    const headers = new Headers(options.headers);
    let body: BodyInit | undefined = options.form ?? options.body;
    if (options.json !== undefined) {
      headers.set('content-type', 'application/json');
      body = JSON.stringify(options.json);
    }
    if (options.cookie) headers.set('cookie', options.cookie);
    const response = await api.fetch(new Request(`https://example.test/api${path}`, { method: options.method ?? (body ? 'POST' : 'GET'), headers, body }), env);
    const text = await response.text();
    let data: any;
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
    // The session cookie when one is set; otherwise the first cookie (e.g. the Google state).
    const cookies = response.headers.getSetCookie().map((c) => c.split(';')[0]);
    const cookie = cookies.find((c) => c.startsWith('rch_session=') && c !== 'rch_session=') ?? cookies[0];
    return { status: response.status, data: data as T & { message?: string; code?: string }, cookie };
  }

  /**
   * Creates an account (e-mail <phone>@teste.dev) with that celular registered for the WhatsApp bot,
   * and returns the session cookie.
   */
  async function login(phone: string, name: string) {
    now = undefined;
    const result = await call('/auth/signup', { json: { name, email: `${phone}@teste.dev`, password: 'senha-segura-1' } });
    if (result.status !== 201) throw new Error(`signup failed: ${JSON.stringify(result.data)}`);
    await call('/me', { method: 'PATCH', cookie: result.cookie, json: { phone } });
    return result.cookie!;
  }

  /** Pretends WhatsApp delivered a message (text or a tapped button) to the webhook. */
  async function sendWhatsApp(from: string, message: { text?: string; replyId?: string; type?: string; id?: string }) {
    const body = JSON.stringify(webhookPayload({ id: message.id ?? `wamid.test.${++messageSeq}`, from, ...message }));
    return call('/whatsapp/webhook', { body, headers: { 'content-type': 'application/json', 'x-hub-signature-256': await signWebhook(body) } });
  }

  return {
    call,
    login,
    sendWhatsApp,
    whatsapp,
    database,
    setNow: (iso: string | undefined) => {
      now = iso;
    },
    /** Messages the bot sent to one number since the last clear. */
    sentTo: (phone: string) => whatsapp.sent.filter((m) => m.to === phone),
  };
}

export type Harness = ReturnType<typeof createHarness>;

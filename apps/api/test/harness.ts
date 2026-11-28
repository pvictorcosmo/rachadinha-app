import { createLocalEnv, signWebhook, webhookPayload } from '../../../tools/local-runtime/local-env';
import { createApi } from '../src/http/app';
import { createDependencies } from '../src/infrastructure/container';
import { RecordingWhatsAppGateway } from '../src/infrastructure/whatsapp/recording-whatsapp.gateway';

/**
 * Runs the real API in-process: real routes, use cases, SQL and migrations on Node's SQLite,
 * with a WhatsApp gateway that records what would have been sent.
 */
export function createHarness() {
  const { env, database } = createLocalEnv();
  const whatsapp = new RecordingWhatsAppGateway();
  let now: string | undefined;
  const api = createApi((bindings) => ({ ...createDependencies({ ...bindings, FIXED_NOW: now }), whatsapp }));
  let messageSeq = 0;

  async function call<T = any>(path: string, options: { method?: string; json?: unknown; cookie?: string; headers?: Record<string, string>; body?: string } = {}) {
    const headers = new Headers(options.headers);
    let body: string | undefined = options.body;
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
    const cookie = response.headers.get('set-cookie')?.split(';')[0];
    return { status: response.status, data: data as T & { message?: string; code?: string }, cookie };
  }

  /** Logs in (creating the account the first time) and returns the session cookie. */
  async function login(phone: string, name: string) {
    now = undefined;
    await call('/auth/code', { json: { phone } });
    const template = [...whatsapp.sent].reverse().find((m) => m.kind === 'template' && m.template === 'codigo_de_acesso');
    if (!template || template.kind !== 'template') throw new Error('no login code sent');
    const result = await call('/auth/verify', { json: { phone, code: template.params[0], name } });
    if (result.status !== 200) throw new Error(`login failed: ${JSON.stringify(result.data)}`);
    whatsapp.clear();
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

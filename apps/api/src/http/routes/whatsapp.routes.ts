import { Hono } from 'hono';
import { handleIncomingMessage, type IncomingMessage } from '../../application/use-cases/bot.use-cases';
import type { ApiEnv } from '../http-context';

/**
 * Webhook of the WhatsApp Cloud API.
 * GET  → Meta checks the URL once (hub.verify_token must match WHATSAPP_VERIFY_TOKEN).
 * POST → every incoming message, signed with the app secret (X-Hub-Signature-256).
 */
export const whatsappRoutes = new Hono<ApiEnv>();

whatsappRoutes.get('/whatsapp/webhook', (c) => {
  const deps = c.get('deps');
  const mode = c.req.query('hub.mode');
  const token = c.req.query('hub.verify_token');
  if (mode === 'subscribe' && deps.secrets.whatsappVerifyToken && token === deps.secrets.whatsappVerifyToken) {
    return c.text(c.req.query('hub.challenge') ?? '');
  }
  return c.text('forbidden', 403);
});

type WebhookPayload = {
  entry?: {
    changes?: {
      value?: {
        messages?: {
          id: string;
          from: string;
          type: string;
          text?: { body?: string };
          interactive?: { type?: string; button_reply?: { id?: string }; list_reply?: { id?: string } };
          button?: { payload?: string; text?: string };
        }[];
      };
    }[];
  }[];
};

export function extractMessages(payload: WebhookPayload): IncomingMessage[] {
  const messages: IncomingMessage[] = [];
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const m of change.value?.messages ?? []) {
        if (!m?.id || !m.from) continue;
        if (m.type === 'text') messages.push({ id: m.id, from: m.from, type: 'text', text: m.text?.body ?? '' });
        else if (m.type === 'interactive') {
          const replyId = m.interactive?.button_reply?.id ?? m.interactive?.list_reply?.id;
          messages.push({ id: m.id, from: m.from, type: replyId ? 'reply' : 'other', replyId });
        } else if (m.type === 'button') messages.push({ id: m.id, from: m.from, type: 'text', text: m.button?.text ?? '' });
        else messages.push({ id: m.id, from: m.from, type: 'other' });
      }
    }
  }
  return messages;
}

whatsappRoutes.post('/whatsapp/webhook', async (c) => {
  const deps = c.get('deps');
  const raw = await c.req.text();
  const signature = c.req.header('x-hub-signature-256')?.replace(/^sha256=/, '') ?? '';
  const secret = deps.secrets.whatsappAppSecret;
  if (!secret || !signature || !(await deps.hasher.safeEqual(signature, await deps.hasher.hmac(secret, raw)))) {
    return c.text('invalid signature', 401);
  }

  let payload: WebhookPayload;
  try {
    payload = JSON.parse(raw);
  } catch {
    return c.text('ok');
  }
  // Always answer 200: Meta retries failures, and a retry of a broken message would fail again.
  for (const message of extractMessages(payload)) {
    try {
      await handleIncomingMessage(deps, message);
    } catch (error) {
      console.error('Erro ao tratar mensagem do WhatsApp', message.id, error);
    }
  }
  return c.text('ok');
});

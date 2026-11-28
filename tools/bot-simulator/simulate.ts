import { signWebhook, webhookPayload } from '../local-runtime/local-env';

/**
 * Pretends to be WhatsApp sending a message to the bot of the local server (npm run dev).
 * The bot's answer is printed in the server terminal.
 *
 *   npm run bot -- 5585988124410 "leite 100 todos"
 *   npm run bot -- 5585988124410 --tap g:1:2        (taps a button: id shown in the server log)
 */
const [phone, ...rest] = process.argv.slice(2);
if (!phone || !rest.length) {
  console.log('Uso: npm run bot -- <celular com 55> "mensagem"   ou   npm run bot -- <celular> --tap <id do botão>');
  process.exit(1);
}
const tap = rest[0] === '--tap' ? rest[1] : undefined;
const body = JSON.stringify(webhookPayload({ id: `wamid.local.${Date.now()}`, from: phone, text: tap ? undefined : rest.join(' '), replyId: tap }));
const port = Number(process.env.PORT ?? 8788);
const response = await fetch(`http://127.0.0.1:${port}/api/whatsapp/webhook`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-hub-signature-256': await signWebhook(body) },
  body,
});
console.log(response.ok ? 'Mensagem entregue ao bot. Veja a resposta no terminal do servidor.' : `Falhou: ${response.status} ${await response.text()}`);

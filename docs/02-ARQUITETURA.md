# Arquitetura

Monorepo, tudo na Cloudflare (mesmo modelo do projeto Sophia 15 anos).

```
rachadinha-app/
├─ apps/
│  ├─ api/          Hono: domain → application (ports, use-cases) → infrastructure (database, whatsapp, crypto, container.ts) → http
│  └─ web/          Vite + React + TypeScript, uma página só (React Router), celular primeiro
├─ packages/shared  regras puras usadas no front e no back: dinheiro, divisão, saldos, Pix, leitor do bot, contrato da API
├─ functions/api/[[route]].ts   Pages Function que entrega /api/* ao Hono
├─ migrations/      SQL do D1
├─ tools/           servidor local (Node + SQLite), simulador do bot, runtime local
└─ docs/
```

| Camada | Escolha |
|---|---|
| Hospedagem | Cloudflare Pages, projeto `rachadinha` |
| API | Pages Functions + Hono + zod |
| Banco | D1 (`rachadinha-db`, e `rachadinha-db-preview` para branches) |
| Login | E-mail e senha (PBKDF2 do Web Crypto) e Google OAuth opcional (`GoogleOAuthClient`) |
| WhatsApp (desligado) | Cloud API da Meta (`CloudWhatsAppGateway`); sem credenciais, `RecordingWhatsAppGateway` só imprime no terminal |
| Front | Vite + React 19 + React Router 7 |
| Testes | Vitest: unidade (`packages/shared`) e API real em Node com SQLite (`apps/api/test`) |

## Dados

Tabelas definidas nas migrations:
`users` (e-mail, hash da senha, Google, celular opcional), `login_attempts`, `expense_groups`, `members` (user_id nulo = nome sem conta), `expenses` (+ `expense_payers`,
`expense_participants`), `settlements`, `comments`, `activity`, `bot_processed_messages`, `bot_pending_commands`.
Despesas guardam o total em centavos e, opcionalmente, quantidade e preço por unidade; o saldo sempre usa o total.
Migration `0006_expense_quantities.sql` adiciona esses metadados com quantidade padrão 1 para os lançamentos existentes.

**Saldos não são guardados.** A cada leitura, `ledger.service.ts` carrega despesas e pagamentos do grupo e calcula tudo
com `packages/shared`. É isso que faz "todo o grupo" acompanhar quem entra depois.

## API (`/api`)

| Método e rota | O que faz |
|---|---|
| `GET /auth/options`, `POST /auth/signup`, `POST /auth/login`, `POST /auth/logout`, `POST /auth/password` | Conta e login |
| `GET /auth/google`, `GET /auth/google/callback` | Entrar com Google (quando configurado) |
| `GET/PATCH /me` | Perfil, chave Pix e celular do bot |
| `PUT/DELETE /me/photo`, `PUT/DELETE /groups/:id/photo`, `GET /photos/:token` | Fotos de pessoas e grupos. O ícone vai em `PATCH /me` (`avatarIcon`) e `PATCH /groups/:id` (`icon`), sempre uma chave de `AVATAR_ICONS` |
| `GET/POST /groups/:id/shopping`, `PATCH/DELETE /groups/:id/shopping/:item`, `POST /groups/:id/shopping/clear-bought` | Lista de compras do grupo (tabela `shopping_items`); toda resposta devolve a lista inteira |
| `GET /home`, `GET /activity` | Início (saldos por grupo e por pessoa) e atividade |
| `POST /groups`, `GET/PATCH /groups/:id`, `POST /groups/:id/members` | Grupos |
| `GET /invites/:token`, `POST /invites/:token/join` | Convite e "Quem é você?" |
| `POST /groups/:id/expenses`, `GET/PATCH/DELETE /groups/:id/expenses/:eid`, `POST …/comments` | Despesas; edição atualiza pagadores e divisão e registra o efeito incremental na Atividade |
| `POST /groups/:id/expenses/draft`, `POST /groups/:id/balance/explanation` | Workers AI interpreta texto para preencher um rascunho (incluindo quantidade e preço unitário) e explica fatos de saldo já calculados pelo servidor; a pessoa revisa antes de salvar |
| `POST /groups/:id/reminders`, `/notifications/*` | Lembretes por Resend e Web Push; assinaturas push são individuais por usuário/dispositivo |
| `POST /groups/:id/receipts/extract`, `GET …/receipts/:rid/image`, `DELETE /groups/:id/receipts/:rid` | Foto privada no R2; Workers AI sugere itens e a pessoa revisa antes de criar despesas separadas |
| `POST /groups/:id/settlements`, `GET /groups/:id/pix?to=&amount=` | Quem deve registra o próprio pagamento; a API valida a dívida atual antes de atualizar o saldo. Pix copia e cola |
| `GET/POST /whatsapp/webhook` | Bot (ver `04-WHATSAPP.md`) |

## Segurança

- Senha: PBKDF2-SHA256, 100 000 iterações, sal de 16 bytes; mesma resposta para e-mail inexistente e senha errada; 10 erros por e-mail em 15 min bloqueiam.
- Google: `state` aleatório em cookie de 10 min; só volta para caminhos do próprio site; liga a conta pelo e-mail verificado.
- Sessão: cookie `rch_session` HttpOnly, Secure, SameSite=Lax, 60 dias, assinado com `SESSION_SECRET` ou, sem ele, com uma chave aleatória que o app cria uma vez e guarda em `app_settings`.
- Grupos só aparecem para quem faz parte (fora do grupo responde 404, como se não existisse).
- Webhook: assinatura `X-Hub-Signature-256` conferida com `WHATSAPP_APP_SECRET` em tempo constante; mensagens repetidas ignoradas.
- Fotos: o navegador corta em quadrado de 320 px (WebP ou JPEG) antes de enviar; a API aceita até 300 KB e confere os primeiros bytes (só JPEG e WebP, nada de SVG). Ficam em D1 (`photos`, base64) com um token aleatório que muda a cada troca, então o endereço pode ficar em cache por um ano. São públicas para quem tem o endereço, como os nomes na página de convite.
- Chave Pix de uma pessoa só aparece para quem está no mesmo grupo e precisa pagar a ela.
- Recibos ficam privados no R2 e só são servidos a membros do grupo; a imagem vai ao Workers AI para extração, mas itens e valores só entram no livro depois da confirmação do usuário.
- Rascunhos por texto e explicações de saldo usam Workers AI somente após ação explícita de um membro autenticado. IDs de membros são limitados ao grupo; valores do saldo e efeitos dos lançamentos são calculados pela API, e sugestões da IA não alteram o livro sem confirmação.

## Integrações de produção

- Criar os buckets `rachadinha-receipts` e `rachadinha-receipts-preview`, habilitar o binding Workers AI `AI` e aplicar as migrations D1 em cada ambiente.
- Configurar `RESEND_API_KEY` e `RESEND_FROM_EMAIL` com um remetente verificado no Resend.
- Gerar um par VAPID (`npx --yes web-push generate-vapid-keys`) e configurar `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT`; a chave pública é entregue ao PWA pela API.
- Segredos podem ser cadastrados com `npx wrangler pages secret put NOME --project-name rachadinha`; use o ambiente de preview para os segredos do preview.
- Em desenvolvimento com as integrações Cloudflare, use `npm run dev:cloudflare`; `npm run dev` usa um runtime local sem R2/Workers AI.

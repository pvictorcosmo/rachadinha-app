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

Tabelas em `migrations/0001_initial_schema.sql`:
`users` (e-mail, hash da senha, Google, celular opcional), `login_attempts`, `expense_groups`, `members` (user_id nulo = nome sem conta), `expenses` (+ `expense_payers`,
`expense_participants`), `settlements`, `comments`, `activity`, `bot_processed_messages`, `bot_pending_commands`.

**Saldos não são guardados.** A cada leitura, `ledger.service.ts` carrega despesas e pagamentos do grupo e calcula tudo
com `packages/shared`. É isso que faz "todo o grupo" acompanhar quem entra depois.

## API (`/api`)

| Método e rota | O que faz |
|---|---|
| `GET /auth/options`, `POST /auth/signup`, `POST /auth/login`, `POST /auth/logout`, `POST /auth/password` | Conta e login |
| `GET /auth/google`, `GET /auth/google/callback` | Entrar com Google (quando configurado) |
| `GET/PATCH /me` | Perfil, chave Pix e celular do bot |
| `GET /home`, `GET /activity` | Início (saldos por grupo e por pessoa) e atividade |
| `POST /groups`, `GET/PATCH /groups/:id`, `POST /groups/:id/members` | Grupos |
| `GET /invites/:token`, `POST /invites/:token/join` | Convite e "Quem é você?" |
| `POST /groups/:id/expenses`, `GET/DELETE /groups/:id/expenses/:eid`, `POST …/comments` | Despesas |
| `POST /groups/:id/settlements`, `GET /groups/:id/pix?to=&amount=` | Pagamentos e Pix copia e cola |
| `GET/POST /whatsapp/webhook` | Bot (ver `04-WHATSAPP.md`) |

## Segurança

- Senha: PBKDF2-SHA256, 100 000 iterações, sal de 16 bytes; mesma resposta para e-mail inexistente e senha errada; 10 erros por e-mail em 15 min bloqueiam.
- Google: `state` aleatório em cookie de 10 min; só volta para caminhos do próprio site; liga a conta pelo e-mail verificado.
- Sessão: cookie `rch_session` HttpOnly, Secure, SameSite=Lax, 60 dias, assinado com `SESSION_SECRET` ou, sem ele, com uma chave aleatória que o app cria uma vez e guarda em `app_settings`.
- Grupos só aparecem para quem faz parte (fora do grupo responde 404, como se não existisse).
- Webhook: assinatura `X-Hub-Signature-256` conferida com `WHATSAPP_APP_SECRET` em tempo constante; mensagens repetidas ignoradas.
- Chave Pix de uma pessoa só aparece para quem está no mesmo grupo e precisa pagar a ela.

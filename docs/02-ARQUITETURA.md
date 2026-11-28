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
| WhatsApp | Cloud API da Meta (`CloudWhatsAppGateway`); sem credenciais, `RecordingWhatsAppGateway` imprime no terminal |
| Front | Vite + React 19 + React Router 7 |
| Testes | Vitest: unidade (`packages/shared`) e API real em Node com SQLite (`apps/api/test`) |

## Dados

Tabelas em `migrations/0001_initial_schema.sql`:
`users`, `login_codes`, `expense_groups`, `members` (user_id nulo = nome sem conta), `expenses` (+ `expense_payers`,
`expense_participants`), `settlements`, `comments`, `activity`, `bot_processed_messages`, `bot_pending_commands`.

**Saldos não são guardados.** A cada leitura, `ledger.service.ts` carrega despesas e pagamentos do grupo e calcula tudo
com `packages/shared`. É isso que faz "todo o grupo" acompanhar quem entra depois.

## API (`/api`)

| Método e rota | O que faz |
|---|---|
| `POST /auth/code`, `POST /auth/verify`, `POST /auth/logout`, `GET/PATCH /me` | Login por código no WhatsApp, perfil e chave Pix |
| `GET /home`, `GET /activity` | Início (saldos por grupo e por pessoa) e atividade |
| `POST /groups`, `GET/PATCH /groups/:id`, `POST /groups/:id/members` | Grupos |
| `GET /invites/:token`, `POST /invites/:token/join` | Convite e "Quem é você?" |
| `POST /groups/:id/expenses`, `GET/DELETE /groups/:id/expenses/:eid`, `POST …/comments` | Despesas |
| `POST /groups/:id/settlements`, `GET /groups/:id/pix?to=&amount=` | Pagamentos e Pix copia e cola |
| `GET/POST /whatsapp/webhook` | Bot (ver `04-WHATSAPP.md`) |

## Segurança

- Código de login: 6 dígitos, 10 min, 5 tentativas, um novo a cada 30 s; só o HMAC fica no banco.
- Sessão: cookie `rch_session` HttpOnly, Secure, SameSite=Lax, assinado com `SESSION_SECRET`, 60 dias.
- Grupos só aparecem para quem faz parte (fora do grupo responde 404, como se não existisse).
- Webhook: assinatura `X-Hub-Signature-256` conferida com `WHATSAPP_APP_SECRET` em tempo constante; mensagens repetidas ignoradas.
- Chave Pix de uma pessoa só aparece para quem está no mesmo grupo e precisa pagar a ela.

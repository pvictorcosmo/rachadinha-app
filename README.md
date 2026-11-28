# Rachadinha

Dividir a conta sem climão. Lance o gasto, o app calcula quem deve quanto e você acerta no Pix.
Grátis para rodar: Cloudflare Pages + D1, login por e-mail e senha.

- Grupos com convite por link: entre como convidado escolhendo seu nome e uma senha; recupere o acesso com o mesmo link e só a senha; crie uma conta depois para participar de mais grupos
- Configurações do grupo: criador edita o nome e pode excluir o grupo; participantes podem sair sem apagar o histórico
- Dividir igual, por valores, por porcentagem ou por cotas, com um ou vários pagadores
- **Todo o grupo**: quem entrar depois também divide
- Simplificar dívidas, Pix copia e cola com o valor certo, atividade com tudo que mudou
- Entrar com e-mail e senha, ou com Google (opcional, grátis)
- Bot do WhatsApp pronto no código, desligado nesta versão (ver `docs/04-WHATSAPP.md`)

## Rodar no computador

Precisa de Node 22 ou mais novo.

```bash
npm install
cp .dev.vars.example .dev.vars
npm run dev
```

Abra http://localhost:5173 e crie uma conta com qualquer e-mail.

## Testes

```bash
npm test && npm run typecheck && npm run build
```

## Publicar na Cloudflare

Os bancos `rachadinha-db` e `rachadinha-db-preview` já existem (ids no `wrangler.toml`).

1. Painel da Cloudflare → Workers e Pages → Criar → Pages → **Conectar ao Git** → este repositório.
   Build: `npm run build` · saída: `apps/web/dist` · variável `NODE_VERSION=22`. O `wrangler.toml` liga o banco sozinho.
2. Não precisa de segredo: sem `SESSION_SECRET`, o app cria a própria chave de sessão e guarda no banco.
3. Cada push na `main` publica em produção; outras branches viram preview.
4. Migrations novas: `npm run db:migrate:remote` (e `db:migrate:preview`).
5. Opcional: "Entrar com Google" (`GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`, URI de retorno `https://rachadinha.pages.dev/api/auth/google/callback`).

Documentação em `docs/`.

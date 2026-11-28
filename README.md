# Rachadinha

Dividir a conta sem climão. Lance o gasto, o app calcula quem deve quanto e você acerta no Pix.
Ou nem abra o app: mande **"leite 100 todos"** no WhatsApp do Rachadinha.

- Grupos com convite por link e "Quem é você?" para quem ainda não tem conta
- Dividir igual, por valores, por porcentagem ou por cotas, com um ou vários pagadores
- **Todo o grupo**: quem entrar depois também divide
- Simplificar dívidas, Pix copia e cola com o valor certo, atividade com tudo que mudou
- Bot no privado do WhatsApp: lança, pergunta o grupo com botões, desfaz e avisa todo mundo

## Rodar no computador

Precisa de Node 22 ou mais novo.

```bash
npm install
cp .dev.vars.example .dev.vars
npm run dev
```

Abra http://localhost:5173 e entre com qualquer celular: o código de 6 números aparece no terminal.
Para conversar com o bot: `npm run bot -- <seu celular com 55> "leite 100 todos"`.

## Testes

```bash
npm test && npm run typecheck && npm run build
```

## Publicar na Cloudflare

1. `npx wrangler d1 create rachadinha-db` e `npx wrangler d1 create rachadinha-db-preview`; copie os ids para `wrangler.toml`.
2. `npx wrangler pages project create rachadinha --production-branch main`
3. `npx wrangler pages secret put SESSION_SECRET --project-name rachadinha` (texto longo e aleatório).
4. WhatsApp: siga `docs/04-WHATSAPP.md`.
5. No GitHub: segredos `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID`, variável `DEPLOY_ENABLED=true`.
   A partir daí, cada push testa e publica (branch `main` em produção, outras em preview).

Documentação em `docs/`.

# Rachadinha – dividir conta sem climão

App web (celular primeiro) para dividir despesas entre amigos, casa e viagem, parecido com o Splitwise,
com acerto por Pix. Login por e-mail e senha (e "Entrar com Google", opcional). Custo zero na Cloudflare.
O bot do WhatsApp ("leite 100 todos") está pronto no código mas **desligado** nesta primeira versão.

- **Idioma:** toda a interface em português do Brasil. Código, tabelas e rotas em inglês.
- **Público:** pessoas comuns no celular. Simples acima de tudo.

## Leia antes de mexer

| Arquivo | O que tem |
|---|---|
| `docs/01-PRODUTO.md` | Funcionalidades e regras de negócio (todo o grupo, centavos, simplificação) |
| `docs/02-ARQUITETURA.md` | Stack, dados, API, segurança |
| `docs/03-DESIGN.md` | Paleta Mata e Limão, tipografia, regras visuais |
| `docs/04-WHATSAPP.md` | Bot (desligado por enquanto): o que entende, fluxo, modelos da Meta, como ligar |

## Regras do projeto

1. **Dinheiro em centavos inteiros.** Nunca float em banco ou conta. Formatar com `formatBRL`.
2. **Saldos são calculados, não guardados** (`ledger.service.ts`). "Todo o grupo" depende disso.
3. **Regras puras em `packages/shared`** com testes; a API e o front usam as mesmas funções.
4. **Deploy em produção só com o ok do dono do projeto.** Use preview.
5. **Visual:** só a paleta de `docs/03-DESIGN.md`. Sem gradientes decorativos, sem emoji na interface, valores sempre com + ou −.
6. **Acessibilidade:** botões reais, `<label>` em todo campo, contraste 4.5:1, toques ≥ 44 px.
7. **Textos:** frases curtas, voz ativa; erros dizem o que aconteceu e o que fazer.

## Código

- Arquivos em kebab-case com sufixo de papel (`*.use-cases.ts`, `*.repository.ts`, `sql-*.repository.ts`, `*.routes.ts`); componentes React em PascalCase.
- `apps/api`: domain → application (ports, use-cases) → infrastructure (database, whatsapp, crypto, container.ts) → http.
- `apps/web`: `lib/` (api, sessão), `ui/kit.tsx` (componentes), `pages/` (uma por tela).

## Comandos

```bash
npm install
npm run dev          # API local (Node + SQLite em .local-data/) + Vite em http://localhost:5173
npm run bot -- 5585988124410 "leite 100 todos"   # simula o bot (celular cadastrado em Conta)
npm test             # Vitest (unidade + API + bot, com as migrations reais)
npm run typecheck
npm run build
npm run deploy:preview
npm run deploy       # produção: só com autorização
```

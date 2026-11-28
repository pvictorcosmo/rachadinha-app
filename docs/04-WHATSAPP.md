# Bot do WhatsApp

A pessoa conversa com o número do Rachadinha **no privado** e lança despesas do jeito que fala.
Usa a API oficial do WhatsApp (Cloud API da Meta): não precisa de selo verificado nem tem limite de pessoas.

## O que o bot entende

| A pessoa manda | O bot faz |
|---|---|
| `leite 100 todos` | Lança Leite, R$ 100,00, pago por quem mandou, dividido entre **todo o grupo** (inclui quem entrar depois) |
| `@Rachadinha adicionar 100 de leite para todos` | O mesmo (menção, verbo e "de/para" são ignorados) |
| `pizza 90` | Sem dizer quem: todo o grupo |
| `uber 32 eu e diego` / `mercado 240,50 com ana e bruno` | Só quem mandou e as pessoas citadas, em partes iguais |
| `2 pizzas 90` | O valor é o **último** número: R$ 90,00, descrição "2 pizzas" |
| `saldo` | Quanto deve e quanto devem para a pessoa, por grupo |
| `desfazer` | Apaga a última despesa que a pessoa lançou pelo WhatsApp |
| `oi`, `ajuda` | Explica como usar |
| Áudio, foto, figurinha | "Por enquanto eu entendo só mensagens de texto" |

O leitor fica em `packages/shared/src/bot-command.ts` (com testes em `packages/shared/test`).

## O fluxo

1. A mensagem chega em `POST /api/whatsapp/webhook`, assinada pela Meta (`X-Hub-Signature-256`). Sem assinatura válida → 401.
2. O id da mensagem é guardado; a Meta reenvia mensagens e a segunda vez é ignorada.
3. O número de quem mandou é procurado nas contas (com e sem o 9 extra dos celulares brasileiros).
   Número sem conta → o bot manda o link do app.
4. **Um grupo** → lança direto. **2 ou 3 grupos** → pergunta com botões. **4 ou mais** → pergunta com lista (até 10).
   A escolha vale uma vez e por 24 h.
5. Nomes citados são procurados no grupo pelo primeiro nome (ou começo de qualquer nome). Se algum não for encontrado,
   nada é lançado e o bot mostra os nomes do grupo.
6. Responde: *"Lancei **Leite** de R$ 100,00 em **República Casa Amarela**, dividido entre todo o grupo. R$ 25,00 para cada."*
   com o botão **Desfazer** (só quem lançou pode desfazer).
7. Avisa no privado cada outra pessoa do grupo que tem conta, com o modelo `despesa_lancada` e a parte dela.
   Pessoas ainda sem conta não recebem aviso.

Código: `apps/api/src/application/use-cases/bot.use-cases.ts`, rota em `apps/api/src/http/routes/whatsapp.routes.ts`.

## Janela de 24 horas e modelos

O WhatsApp só deixa mandar mensagem livre (texto, botões, lista) para quem escreveu ao bot nas últimas 24 h.
Respostas do bot sempre caem nessa janela. Mensagens que o bot começa precisam de **modelo aprovado pela Meta**:

**`codigo_de_acesso`** — categoria *Autenticação*, idioma *Português (BR)*, botão *Copiar código*.
O texto é o padrão da Meta para autenticação ("*{{1}}* é seu código de verificação.").

**`despesa_lancada`** — categoria *Utilidade*, idioma *Português (BR)*:

```
Oi! {{1}} lançou *{{2}}* de {{3}} em *{{4}}*.
Sua parte: {{5}}.

Ver a despesa: {{6}}

Responda *saldo* para ver tudo o que você deve.
```

Exemplo para aprovação: `Victor`, `Leite`, `R$ 100,00`, `República Casa Amarela`, `R$ 25,00`, `https://rachadinha.pages.dev/grupos/1/despesas/1`.

Os nomes dos modelos podem ser trocados em `wrangler.toml` (`WHATSAPP_TEMPLATE_LOGIN`, `WHATSAPP_TEMPLATE_EXPENSE`).
A Meta cobra por mensagem de modelo enviada (os avisos de despesa são de Utilidade, e os códigos, de Autenticação). As respostas dentro da janela de 24 h não são cobradas.

## Configurar (uma vez)

1. Em [developers.facebook.com](https://developers.facebook.com), crie um app do tipo **Business** e adicione o produto **WhatsApp**.
2. Para testar, use o número de teste que a Meta oferece. Para produção, adicione um número próprio
   (ele não pode estar em uso no WhatsApp comum ou no WhatsApp Business do celular).
3. No Business Manager, crie um **usuário do sistema** com as permissões `whatsapp_business_messaging` e
   `whatsapp_business_management` e gere um token permanente.
4. Em *WhatsApp → Configuração*, cadastre o webhook:
   - URL: `https://rachadinha.pages.dev/api/whatsapp/webhook`
   - Token de verificação: o mesmo valor de `WHATSAPP_VERIFY_TOKEN` (qualquer texto que você escolher)
   - Assine o campo **messages**.
5. Crie os dois modelos acima e espere a aprovação.
6. Cadastre os segredos no Cloudflare (produção e, se quiser, preview):

   ```bash
   npx wrangler pages secret put WHATSAPP_ACCESS_TOKEN --project-name rachadinha     # token do passo 3
   npx wrangler pages secret put WHATSAPP_PHONE_NUMBER_ID --project-name rachadinha  # "Phone number ID" do painel
   npx wrangler pages secret put WHATSAPP_APP_SECRET --project-name rachadinha       # Configurações do app → Básico → Chave secreta
   npx wrangler pages secret put WHATSAPP_VERIFY_TOKEN --project-name rachadinha
   ```
7. No GitHub, crie a variável `VITE_WHATSAPP_NUMBER` com o número do bot (ex.: `5585999990000`).
   A tela **Conta** passa a mostrar o botão "Abrir conversa no WhatsApp".

## Testar sem a Meta

```bash
npm run dev                                         # códigos de login e respostas do bot aparecem no terminal
npm run bot -- 5585988124410 "leite 100 todos"      # simula uma mensagem (use o celular da sua conta local)
npm run bot -- 5585988124410 --tap g:1:2            # simula o toque num botão (o id aparece no terminal)
```

Os testes automáticos do bot ficam em `apps/api/test/bot.test.ts`.

## Próximos passos

- Foto da nota e QR da NFC-e pelo WhatsApp (ler os itens e perguntar quem consumiu o quê).
- Áudio ("paguei cem no mercado pra todo mundo"), transcrito e lido pelo mesmo leitor.
- Grupos criados pelo próprio Rachadinha (API de grupos da Meta): exige conta comercial oficial e no máximo 8 pessoas.

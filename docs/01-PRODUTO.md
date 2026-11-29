# Produto

**Rachadinha**: dividir conta sem climão. Lance o gasto, o app calcula quem deve quanto e você acerta no Pix.
Parecido com o Splitwise, pensado para o Brasil e para o celular.

## Princípios

- **Simples de usar.** Uma ação principal por tela. Nova despesa numa frase: "Pago por *você* e dividido *igualmente*".
- **Celular primeiro.** 360–430 px, toques de no mínimo 44 px, barra de ação fixa embaixo.
- **Entrada simples e custo zero.** Pelo convite, entre no grupo com seu nome; crie uma conta com e-mail e senha (ou Google) para participar de mais grupos. Nada de SMS ou WhatsApp pago nesta versão.
- **Sem dinheiro passando pelo app.** O Pix vai direto de um banco para o outro; o Rachadinha só registra.

## Funcionalidades (MVP)

| Área | O que tem |
|---|---|
| Conta | Criar conta e entrar com e-mail e senha; "Entrar com Google" (opcional); trocar senha; nome; foto ou um dos ícones do app (sem nenhum, aparecem as iniciais); chave Pix (celular, CPF, CNPJ, e-mail ou aleatória); aparência clara, escura ou automática |
| Grupos | Criar com nomes de quem ainda não tem conta; editar nome; foto ou ícone do grupo (qualquer participante troca); link de convite; entrar como convidado escolhendo um nome ou informando outro e criando uma senha; recuperar o acesso com o mesmo link e senha; sair sem apagar o histórico; criador pode excluir grupo e seus dados; criar uma conta depois para participar de mais grupos |
| Despesas | Valor total, descrição, data, categoria e quantidade/preço por unidade opcionais; **todo o grupo**; dividir igual, por valores, por % ou por cotas; um ou vários pagadores; comentários; editar com registro na Atividade; rascunho por texto natural e foto de recibo com itens sugeridos por IA, sempre revisados antes de lançar; apagar |
| Saldos | Por grupo e por pessoa (aba Amigos); explicar o saldo com IA usando despesas e acertos calculados pelo app e links para conferir os lançamentos; simplificar dívidas (liga/desliga por grupo) |
| Acertos | Pagar com Pix copia e cola com o valor preenchido; quem deve confirma "Já paguei" ou "Paguei em dinheiro" para atualizar o saldo; lembrete manual por notificação push/PWA e e-mail |
| Lista de compras | Por grupo: qualquer pessoa coloca o que lembrar (nome padronizado, como nas despesas); quem comprar marca e todos veem quem foi; desmarcar, apagar e limpar comprados; "Lançar o que você comprou" abre a despesa já com nome e categoria mercado |
| Atividade | Tudo que mudou nos grupos, com quem fez e o efeito no seu saldo |
| Bot do WhatsApp | **Desligado nesta versão.** Pronto no código: `leite 100 todos` no privado vira despesa (ver `04-WHATSAPP.md`) |

## Regras de negócio

- Dinheiro sempre em **centavos inteiros**.
- **Todo o grupo**: a despesa é dividida igualmente entre todas as pessoas do grupo **no momento do cálculo**.
  Quem entrar depois passa a dividir as despesas marcadas assim (os saldos são recalculados).
  Uma lista fixa de pessoas não muda quando alguém entra.
- Centavos que sobram ficam com **quem pagou** (se participa); senão, com quem tinha a maior fração.
- Saldo: positivo = recebe; negativo = paga. A soma dos saldos de um grupo é sempre zero.
- Simplificar dívidas: menor número de transferências; ninguém paga nem recebe mais do que o próprio saldo.
- Qualquer pessoa do grupo pode lançar, editar, comentar e apagar despesas. Só quem deve pode registrar o pagamento que fez, limitado à dívida pendente atual; o saldo é atualizado imediatamente e o registro fica na Atividade. O app não verifica a transferência no banco.
- Senha: mínimo 8 caracteres, guardada só como hash (PBKDF2). 10 erros seguidos no mesmo e-mail bloqueiam por 15 min.
- Esqueceu a senha: entra com o Google usando o mesmo e-mail (quando ligado). Recuperação por e-mail fica para quando houver domínio próprio.
- Pelo WhatsApp (quando ligado), quem manda a mensagem é quem pagou; só quem lançou pode desfazer pelo bot.

## Fora do MVP (próximos)

Ver `docs/04-WHATSAPP.md` (foto da nota, áudio) e as ideias: mesa compartilhada no bar, dividir por dias de presença,
caixinha de viagem, compras parceladas, contas com vencimento, fechamento do mês, proporcional à renda, regras automáticas.
Telas já desenhadas no canvas de design: dividir por item com leitura da NFC-e e resumo por categoria.

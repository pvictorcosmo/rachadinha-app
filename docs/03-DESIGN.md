# Design

Telas desenhadas no canvas de design (página "v2 · celular"). O app segue a mesma linguagem do Sophia 15 anos:
cartões brancos arredondados, botões em pílula, barra de ação fixa embaixo, uma ação principal por tela.

## Paleta Mata e Limão (única, usada em tudo)

| Nome | Cor | Uso |
|---|---|---|
| Mata | `#12332C` | texto, botão principal, cartão de saldo |
| Mata 2 | `#1C4A40` | superfícies sobre o Mata |
| Limão | `#C6EF5E` | destaque, "Pagar com Pix", botão +, seleção |
| Sereno | `#EDF3EE` | fundo das telas |
| Borda | `#D3E0D6` | campos e divisórias |
| Mudo | `#5B6E66` | texto de apoio (5,6:1 no branco) |
| Recebe | `#1E7A4E` / fundo `#E3F3E9` | te devem, pago |
| Deve | `#C24A24` / fundo `#FCE9E1` | você deve, apagar |

Avatares, nesta ordem: foto; ícone do app; iniciais.
- Iniciais: limão (você), e pastéis com texto escuro: `#FCE9E1/#8E3418`, `#DDE9F8/#244F86`, `#F2E6D3/#6E4A1E`, `#E7E2F6/#4E3F94`.
- Ícone: traço Limão sobre Mata (Mata 2 no escuro); o seu, traço Mata sobre Limão, como o logo.
  São 37 ícones de linha no mesmo traço dos ícones do app (`packages/shared/src/avatar-icons.ts`):
  20 para pessoas (sol, lua, gato, foguete…) e 20 para grupos (casa, praia, viagem, bar, mercado…). Nada de emoji.
Tokens em `apps/web/src/styles.css`.

## Tipografia

- **Bricolage Grotesque** 700: títulos e valores (R$ 312,40).
- **Figtree** 400–700: todo o resto. Corpo 16 px, rótulos 14 px, apoio 13 px.

## Regras

- Dinheiro sempre com sinal **+** ou **−**, nunca só pela cor.
- Cartões raio 24, campos raio 14, botões em pílula: principal 56 px, secundário 44 px.
- Sombra só na barra fixa, tingida de Mata. Sem gradientes decorativos, sem emoji na interface.
- Botões reais, `<label>` em todo campo, foco visível, `prefers-reduced-motion` respeitado.
- Textos curtos, em voz ativa, letra minúscula fora do início da frase.

## Modo escuro

Mesma paleta Mata e Limão, com os papéis trocados. A escolha fica em Conta → Aparência
(Automático, Claro, Escuro) e é guardada no aparelho (`localStorage` `rch-tema`).
O `index.html` aplica o tema antes do primeiro desenho; `src/lib/theme.ts` cuida do resto.

| Token | Claro | Escuro |
|---|---|---|
| `--sereno` (fundo) | #EEF3EF | #0B1D19 |
| `--branco` (cartão) | #FFFFFF | #132C26 |
| `--campo` | — | #183730 |
| `--borda` | — | #2B4D44 |
| `--tinta` (texto) | Mata | #E8F1EC |
| `--primaria` (botão principal) | Mata | Limão |
| `--sobre-primaria` | branco | Mata |
| `--recebe` / `--deve` | — | #5FD39A / #FF9A76 |

Regra: no CSS e nos estilos inline, use os papéis (`--tinta`, `--primaria`, `--sobre-primaria`, `--hero`)
em vez de `--mata` ou `#fff`. Limão sempre leva texto Mata, nos dois modos.

import { parseAmountToCents } from './money';
import { fold } from './text';

/**
 * Understands what people write to the Rachadinha bot on WhatsApp.
 *
 *   "leite 100 todos"                          → Leite, R$ 100,00, todo o grupo
 *   "@Rachadinha adicionar 100 de leite para todos"
 *   "mercado 240,50 com ana e bruno"           → só você, Ana e Bruno
 *   "uber 32 eu e diego"                       → você e Diego
 *   "pizza 90"                                 → sem dizer quem: todo o grupo
 *   "saldo", "desfazer", "ajuda"
 *
 * Whoever sends the message is the one who paid. Names are matched to group members later, by the API.
 */
export type BotCommand =
  | { kind: 'expense'; description: string; amountCents: number; people: BotPeople }
  | { kind: 'balance' }
  | { kind: 'undo' }
  | { kind: 'help' }
  | { kind: 'unknown' };

export type BotPeople = { scope: 'everyone' } | { scope: 'named'; names: string[] };

const MENTION = /^@\S+\s*/;
const VERBS = /^(adicionar|adiciona|adicione|add|lancar|lanca|lance|lancei|paguei|gastei|comprei|anota|anotar|coloca|colocar|bota|botar)\b\s*/;
const LEADING_PREPOSITIONS = /^(de|do|da|dos|das|no|na|nos|nas|em|um|uma|o|a)\s+/;
const EVERYONE = /(?:^|\s)(?:(?:para|pra|p\/|com|entre)\s+)?(todos|todo mundo|todo o grupo|geral|galera|a galera|o grupo|grupo todo)(?=\s|$)/;
const NAMED = /(?:^|\s)(?:(?:para|pra|p\/|com|entre)\s+((?:eu\s+e\s+)?[\p{L}]+(?:\s*(?:,|e)\s*[\p{L}]+)*)|(eu\s+e\s+[\p{L}]+(?:\s*(?:,|e)\s*[\p{L}]+)*))\s*$/u;
const AMOUNT = /(?:^|\s)((?:r\$\s*)?\d[\d.,]*)(?:\s*(?:reais|real|conto|contos|pila|pilas))?(?=\s|$)/;

export function parseBotMessage(input: string): BotCommand {
  const original = input.trim().replace(MENTION, '').replace(/\s+/g, ' ');
  let text = fold(original).replace(/[!?.]+$/, '');

  if (/^(ajuda|help|menu|oi|ola|bom dia|boa tarde|boa noite|como funciona|comandos)\b/.test(text)) return { kind: 'help' };
  if (/^(saldo|meu saldo|quanto (eu )?devo|devo quanto|quem me deve|extrato)\b/.test(text)) return { kind: 'balance' };
  if (/^(desfazer|desfaz|desfaca|apagar ultim[ao]|cancelar ultim[ao]|cancela)\b/.test(text)) return { kind: 'undo' };

  // The last number is the amount ("2 pizzas 90" → R$ 90,00, description "2 pizzas").
  const amountMatch = [...text.matchAll(new RegExp(AMOUNT.source, 'g'))].filter((m) => parseAmountToCents(m[1].replace(/\s/g, ''))).pop();
  if (!amountMatch) return { kind: 'unknown' };
  const amountCents = parseAmountToCents(amountMatch[1].replace(/\s/g, ''));
  if (!amountCents) return { kind: 'unknown' };

  // Work on a copy where every removed piece is blanked, so positions keep matching `original`.
  const keep = Array.from({ length: text.length }, () => true);
  const blank = (start: number, end: number) => {
    for (let i = start; i < end; i++) keep[i] = false;
  };
  const matchIndex = amountMatch.index ?? 0;
  blank(matchIndex + amountMatch[0].indexOf(amountMatch[1]), matchIndex + amountMatch[0].length);

  let people: BotPeople = { scope: 'everyone' };
  const everyone = EVERYONE.exec(text);
  if (everyone) {
    blank(everyone.index, everyone.index + everyone[0].length);
  } else {
    const masked = text
      .split('')
      .map((ch, i) => (keep[i] ? ch : ' '))
      .join('')
      .trimEnd();
    const named = NAMED.exec(masked);
    if (named) {
      const list = (named[1] ?? named[2])
        .split(/\s*(?:,|\be\b)\s*/)
        .map((n) => n.trim())
        .filter((n) => n && n !== 'eu' && n !== 'mim');
      if (list.length) {
        people = { scope: 'named', names: list };
        blank(named.index, named.index + named[0].length);
      }
    }
  }

  let description = original
    .split('')
    .map((ch, i) => (keep[i] ? ch : ' '))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
  text = fold(description);
  const verb = VERBS.exec(text);
  if (verb) description = description.slice(verb[0].length);
  for (let guard = 0; guard < 3; guard++) {
    const prep = LEADING_PREPOSITIONS.exec(fold(description));
    if (!prep) break;
    description = description.slice(prep[0].length);
  }
  description = description.replace(/\s+(de|do|da|no|na|para|pra)$/i, '').trim();
  if (!description) description = 'Despesa';
  description = description[0].toUpperCase() + description.slice(1);
  if (description.length > 80) description = description.slice(0, 80).trim();

  return { kind: 'expense', description, amountCents, people };
}

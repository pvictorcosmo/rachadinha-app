/** Lower case without accents, for matching what people type ("Ônibus" → "onibus"). */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}

/** "maria clara silva" → "MC"-style initials for avatars (first and last word). */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  const first = words[0][0] ?? '';
  const last = words.length > 1 ? (words[words.length - 1][0] ?? '') : '';
  return (first + last).toUpperCase();
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

/** Only digits, with Brazil's country code: "(85) 9 8812-4410" → "5585988124410". Null if it can't be a BR mobile/landline. */
export function normalizePhone(input: string): string | null {
  let digits = input.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  if (!/^55\d{10,11}$/.test(digits)) return null;
  return digits;
}

/** "5585988124410" → "(85) 9 8812-4410" */
export function formatPhone(phone: string): string {
  const d = phone.replace(/^55/, '');
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d[2]} ${d.slice(3, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return phone;
}

/**
 * WhatsApp sometimes reports Brazilian mobiles without the extra 9 ("558588124410").
 * Returns every form the same number can take so lookups match either way.
 */
export function phoneVariants(phone: string): string[] {
  const d = phone.replace(/\D/g, '');
  const m = /^55(\d{2})(\d{8,9})$/.exec(d);
  if (!m) return [d];
  const [, ddd, local] = m;
  if (local.length === 9 && local.startsWith('9')) return [d, `55${ddd}${local.slice(1)}`];
  if (local.length === 8 && /^[6-9]/.test(local)) return [d, `55${ddd}9${local}`];
  return [d];
}

/** Little words that stay in lower case inside a name ("Peito de Frango", "Conta de Luz e Água"). */
const SMALL_WORDS = new Set(['a', 'à', 'ao', 'aos', 'as', 'às', 'com', 'da', 'das', 'de', 'do', 'dos', 'e', 'em', 'na', 'nas', 'no', 'nos', 'o', 'os', 'ou', 'para', 'pra', 'por', 'sem']);

function capitalizeWord(word: string, first: boolean): string {
  // Words with their own casing stay as typed: "iFood", "TV", "McDonald's".
  if (/\p{Ll}/u.test(word) && /\p{Lu}/u.test(word.slice(1))) return word;
  if (/^\p{Lu}{2,}$/u.test(word)) return word;
  // Measures and numbers stay as typed: "2l", "500g", "99".
  if (/^\d/.test(word)) return word;
  const lower = word.toLocaleLowerCase('pt-BR');
  if (!first && SMALL_WORDS.has(lower)) return lower;
  // "pão-de-queijo" → "Pão-de-Queijo": each part, little words included, follows the same rule.
  return lower
    .split(/([-/])/)
    .map((part, i) => (i > 0 && SMALL_WORDS.has(part)) || part === '-' || part === '/' ? part : part.replace(/^(\P{L}*)(\p{L})/u, (_m, before: string, letter: string) => before + letter.toLocaleUpperCase('pt-BR')))
    .join('');
}

/**
 * Standard way to write what was bought: "peito de frango" → "Peito de Frango",
 * "PEITO DE FRANGO" → "Peito de Frango", "conta de luz e água" → "Conta de Luz e Água".
 * Same rule for the app form, the AI, the WhatsApp bot and receipts.
 */
export function formatItemName(raw: string): string {
  let text = raw.trim().replace(/\s+/g, ' ');
  // Everything in capitals (caps lock, receipts) is read as plain text first.
  const letters = text.replace(/[^\p{L}]/gu, '');
  if (letters.length >= 4 && letters === letters.toLocaleUpperCase('pt-BR')) text = text.toLocaleLowerCase('pt-BR');
  return text
    .split(' ')
    .map((word, index) => capitalizeWord(word, index === 0))
    .join(' ');
}

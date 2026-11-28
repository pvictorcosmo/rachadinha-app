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

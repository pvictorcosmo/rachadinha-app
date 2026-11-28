/**
 * Money is always an integer number of cents (centavos). Never floats in storage or math.
 */

const brl = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 12345 → "R$ 123,45". With `signed`, positive values get "+" and negative "−" (U+2212). */
export function formatBRL(cents: number, options: { signed?: boolean } = {}): string {
  const abs = brl.format(Math.abs(cents) / 100);
  if (options.signed) {
    if (cents > 0) return `+R$ ${abs}`;
    if (cents < 0) return `−R$ ${abs}`;
    return `R$ ${abs}`;
  }
  return cents < 0 ? `−R$ ${abs}` : `R$ ${abs}`;
}

/**
 * Reads a Brazilian amount typed by a person and returns cents, or null if it is not a valid amount.
 * Accepts "100", "100,5", "100,50", "1.234,56", "1234.56", "R$ 32", "32 reais".
 * A dot followed by exactly three digits is a thousands separator ("1.234" = 1234 reais).
 */
export function parseAmountToCents(input: string): number | null {
  const text = input.trim().toLowerCase().replace(/^r\$\s*/, '').replace(/\s*(reais|real)$/, '');
  if (!/^\d[\d.,]*$/.test(text)) return null;
  let normalized: string;
  if (text.includes(',')) {
    // Brazilian style: dots are thousands, comma is the decimal separator.
    if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(text)) return null;
    normalized = text.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(text)) {
    normalized = text.replace(/\./g, '');
  } else if (/^\d+(\.\d{1,2})?$/.test(text)) {
    normalized = text;
  } else {
    return null;
  }
  const [whole, fraction = ''] = normalized.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents <= 0) return null;
  return cents;
}

/** Cents as the plain decimal string used in forms and in the Pix payload: 7450 → "74.50". */
export function centsToDecimalString(cents: number): string {
  return (cents / 100).toFixed(2);
}

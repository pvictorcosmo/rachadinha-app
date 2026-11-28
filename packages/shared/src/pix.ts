import { centsToDecimalString } from './money';
import { fold } from './text';

/**
 * Builds a static Pix "copia e cola" (BR Code, EMV format) with the amount already filled in.
 * The money goes straight from the payer's bank to the receiver; Rachadinha never touches it.
 */
export interface PixRequest {
  key: string;
  keyType?: PixKeyType;
  receiverName: string;
  city?: string;
  amountCents: number;
  /** Shown in the receiver's statement; letters and digits only, up to 25. */
  reference?: string;
}

const field = (id: string, value: string) => `${id}${String(value.length).padStart(2, '0')}${value}`;

/** Pix fields accept plain ASCII; accents and symbols are dropped. */
const ascii = (text: string, max: number) =>
  fold(text)
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max) || 'NA';

export function crc16(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export type PixKeyType = 'cpf' | 'cnpj' | 'phone' | 'email' | 'random';
export const PIX_KEY_TYPES: readonly PixKeyType[] = ['cpf', 'cnpj', 'phone', 'email', 'random'];

/**
 * Normalizes the key the way banks expect: phone with +55, CPF/CNPJ digits only, e-mail lower case.
 * Pass the type the person chose; without it, a CPF and a mobile number can look the same.
 */
export function normalizePixKey(key: string, type?: PixKeyType): string {
  const k = key.trim();
  const digits = k.replace(/\D/g, '');
  if (type === 'cpf' || type === 'cnpj') return digits;
  if (type === 'email' || type === 'random') return k.toLowerCase();
  if (type === 'phone') return digits.startsWith('55') && digits.length >= 12 ? `+${digits}` : `+55${digits}`;
  if (k.includes('@')) return k.toLowerCase();
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(k)) return k.toLowerCase();
  if (k.startsWith('+')) return `+${digits}`;
  if (digits.length === 11 && !/^\d{2}9/.test(digits)) return digits; // CPF
  if (digits.length === 14) return digits; // CNPJ
  if (digits.length === 11 || digits.length === 10) return `+55${digits}`; // phone with DDD
  if (digits.length === 13 && digits.startsWith('55')) return `+${digits}`;
  return k;
}

export function buildPixCopyPaste(request: PixRequest): string {
  const reference = (request.reference ?? '').replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***';
  const account = field('00', 'br.gov.bcb.pix') + field('01', normalizePixKey(request.key, request.keyType));
  const payload =
    field('00', '01') +
    field('26', account) +
    field('52', '0000') +
    field('53', '986') +
    field('54', centsToDecimalString(request.amountCents)) +
    field('58', 'BR') +
    field('59', ascii(request.receiverName, 25)) +
    field('60', ascii(request.city ?? 'BRASIL', 15)) +
    field('62', field('05', reference)) +
    '6304';
  return payload + crc16(payload);
}

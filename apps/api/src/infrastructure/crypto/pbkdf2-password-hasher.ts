import type { PasswordHasher } from '../../application/ports/dependencies';

/**
 * Password hashes with PBKDF2-SHA256 from Web Crypto (no native modules, works in Workers and Node).
 * Stored as "pbkdf2$<iterations>$<salt base64>$<hash base64>". Cloudflare Workers caps PBKDF2 at
 * 100 000 iterations, so that is the value used.
 */
const ITERATIONS = 100_000;
const encoder = new TextEncoder();

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function derive(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256));
}

export class Pbkdf2PasswordHasher implements PasswordHasher {
  constructor(private readonly iterations = ITERATIONS) {}

  async hash(password: string) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    return `pbkdf2$${this.iterations}$${toBase64(salt)}$${toBase64(await derive(password, salt, this.iterations))}`;
  }

  async verify(password: string, stored: string) {
    const [scheme, iterations, salt, hash] = stored.split('$');
    if (scheme !== 'pbkdf2' || !iterations || !salt || !hash) return false;
    const actual = await derive(password, fromBase64(salt), Number(iterations));
    const expected = fromBase64(hash);
    if (actual.length !== expected.length) return false;
    let difference = 0;
    for (let i = 0; i < actual.length; i++) difference |= actual[i] ^ expected[i];
    return difference === 0;
  }
}

import type { Hasher } from '../../application/ports/dependencies';

const encoder = new TextEncoder();
const toHex = (buffer: ArrayBuffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Hasher implemented with the Web Crypto API (available in Workers, browsers and Node). */
export class WebCryptoHasher implements Hasher {
  async sha256(text: string) {
    return toHex(await crypto.subtle.digest('SHA-256', encoder.encode(text)));
  }

  async hmac(secret: string, message: string) {
    const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return toHex(await crypto.subtle.sign('HMAC', key, encoder.encode(message)));
  }

  /** Compares fixed-length HMACs so neither length nor position of the first difference leaks. */
  async safeEqual(a: string, b: string) {
    const [ha, hb] = await Promise.all([this.hmac('compare', a), this.hmac('compare', b)]);
    let difference = 0;
    for (let i = 0; i < ha.length; i++) difference |= ha.charCodeAt(i) ^ hb.charCodeAt(i);
    return difference === 0;
  }
}

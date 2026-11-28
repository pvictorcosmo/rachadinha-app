/**
 * The key that signs session cookies. SESSION_SECRET (a Cloudflare secret) wins when set; otherwise the
 * app creates a random 48-byte key once, stores it in D1 (app_settings) and reuses it, so a fresh
 * deployment works with no manual setup. Every isolate reads the same row, so all agree on the key.
 */
let cached: string | undefined;

export async function resolveSessionSecret(env: { SESSION_SECRET?: string; DATABASE: D1Database }): Promise<string> {
  if (env.SESSION_SECRET) return env.SESSION_SECRET;
  if (cached) return cached;
  const random = [...crypto.getRandomValues(new Uint8Array(48))].map((b) => b.toString(16).padStart(2, '0')).join('');
  await env.DATABASE.prepare("INSERT OR IGNORE INTO app_settings (key, value) VALUES ('session_secret', ?)").bind(random).run();
  const row = await env.DATABASE.prepare("SELECT value FROM app_settings WHERE key = 'session_secret'").first<{ value: string }>();
  cached = row!.value;
  return cached;
}

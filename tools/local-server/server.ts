import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { api } from '@rachadinha/api';
import { createLocalEnv } from '../local-runtime/local-env';

/**
 * Local server for development, without the Cloudflare runtime (workerd).
 * Same Hono API as production, Node SQLite file for the database.
 * Without WhatsApp credentials, messages (login codes, bot replies) are printed in this terminal.
 *
 * Environment variables:
 * - PORT (default 8788)
 * - DATA_DIR (default .local-data) — RESET_DATA=1 wipes it on start
 * - SERVE_STATIC=1 also serves the production build (apps/web/dist)
 * - Values in .dev.vars (same file wrangler uses) override the local defaults.
 */
const ROOT = resolve(import.meta.dirname, '../..');
const DATA_DIR = resolve(ROOT, process.env.DATA_DIR ?? '.local-data');
if (process.env.RESET_DATA === '1') rmSync(DATA_DIR, { recursive: true, force: true });
mkdirSync(DATA_DIR, { recursive: true });

function readDevVars(): Record<string, string> {
  const file = resolve(ROOT, '.dev.vars');
  if (!existsSync(file)) return {};
  return Object.fromEntries(
    readFileSync(file, 'utf8')
      .split(/\r?\n/)
      .filter((l) => l.trim() && !l.trim().startsWith('#') && l.includes('='))
      .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
  );
}

const port = Number(process.env.PORT ?? 8788);
const serveBuild = process.env.SERVE_STATIC === '1';
const { env } = createLocalEnv({
  databasePath: resolve(DATA_DIR, 'database.sqlite'),
  vars: { SITE_URL: serveBuild ? `http://localhost:${port}` : 'http://localhost:5173', ...readDevVars() },
});

const app = new Hono();
app.all('/api/*', (c) => api.fetch(c.req.raw, env));

if (serveBuild) {
  const distRoot = relative(process.cwd(), resolve(ROOT, 'apps/web/dist')) || '.';
  app.get('*', serveStatic({ root: distRoot }));
  app.get('*', serveStatic({ root: distRoot, path: 'index.html' }));
}

serve({ fetch: app.fetch, port, hostname: '127.0.0.1' });
console.log(`API local em http://localhost:${port}/api — os códigos de login e as respostas do bot aparecem aqui.`);
console.log('Simule o WhatsApp com: npm run bot -- 5585999990000 "leite 100 todos"');

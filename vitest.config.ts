import { defineConfig } from 'vitest/config';

/**
 * Tests run in Node:
 * - "unit": pure rules of packages/shared (money, splits, balances, bot parser, Pix).
 * - "api": the real HTTP app, SQL repositories and migrations, with Node's SQLite standing in for
 *   Cloudflare D1 (tools/local-runtime) and a fake WhatsApp gateway that records what was sent.
 */
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          include: ['packages/*/test/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        test: {
          name: 'api',
          include: ['apps/api/test/**/*.test.ts'],
          environment: 'node',
        },
      },
    ],
  },
});

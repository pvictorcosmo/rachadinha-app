import { Hono } from 'hono';
import type { Dependencies } from '../application/ports/dependencies';
import { createDependencies } from '../infrastructure/container';
import { resolveSessionSecret } from '../infrastructure/session-secret';
import type { ApiEnv } from './http-context';
import { handleError } from './middleware/error-handler';
import { authRoutes } from './routes/auth.routes';
import { groupRoutes } from './routes/groups.routes';
import { notificationRoutes } from './routes/notifications.routes';
import { photoRoutes } from './routes/photos.routes';
import { shoppingRoutes } from './routes/shopping.routes';
import { whatsappRoutes } from './routes/whatsapp.routes';

export type { CloudflareEnv } from '../infrastructure/container';
export type { ApiEnv } from './http-context';

/**
 * Builds the API (driving adapter). `overrideDependencies` lets tests swap adapters.
 * Mounted under /api by functions/api/[[route]].ts.
 */
export function createApi(overrideDependencies?: (env: ApiEnv['Bindings']) => Dependencies) {
  const api = new Hono<ApiEnv>().basePath('/api');

  api.use('*', async (c, next) => {
    const env = { ...c.env, SESSION_SECRET: await resolveSessionSecret(c.env) };
    c.set('deps', overrideDependencies ? overrideDependencies(env) : createDependencies(env));
    await next();
    c.header('Cache-Control', 'no-store');
    c.header('X-Content-Type-Options', 'nosniff');
  });

  api.route('/', authRoutes);
  api.route('/', groupRoutes);
  api.route('/', notificationRoutes);
  api.route('/', photoRoutes);
  api.route('/', shoppingRoutes);
  api.route('/', whatsappRoutes);

  api.notFound((c) => c.json({ message: 'Endereço não encontrado.', code: 'notFound' }, 404));
  api.onError(handleError);
  return api;
}

export const api = createApi();

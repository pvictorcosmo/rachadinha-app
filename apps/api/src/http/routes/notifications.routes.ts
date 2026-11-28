import { Hono } from 'hono';
import { notificationConfig, removePushSubscription, savePushSubscription } from '../../application/use-cases/notifications.use-cases';
import type { ApiEnv } from '../http-context';
import { requireSession } from '../middleware/session';
import { readBody, schemas } from '../request-parsing';

export const notificationRoutes = new Hono<ApiEnv>();
notificationRoutes.use('/notifications', requireSession);
notificationRoutes.use('/notifications/*', requireSession);

notificationRoutes.get('/notifications/config', async (c) => c.json(await notificationConfig(c.get('deps'))));

notificationRoutes.post('/notifications/subscriptions', async (c) => {
  const subscription = await readBody(c, schemas.pushSubscription);
  await savePushSubscription(c.get('deps'), c.get('user'), subscription);
  return c.json({ ok: true });
});

notificationRoutes.delete('/notifications/subscriptions', async (c) => {
  const { endpoint } = await readBody(c, schemas.removePushSubscription);
  await removePushSubscription(c.get('deps'), c.get('user'), endpoint);
  return c.json({ ok: true });
});

import { Hono } from 'hono';
import type { ShoppingListResponse } from '@rachadinha/shared';
import { addShoppingItem, clearBoughtItems, markShoppingItem, removeShoppingItem, shoppingList } from '../../application/use-cases/shopping.use-cases';
import type { ApiEnv } from '../http-context';
import { requireSession } from '../middleware/session';
import { intParam, readBody, schemas } from '../request-parsing';

/** Lista de compras de cada grupo. Every answer is the whole list, so the screen just redraws. */
export const shoppingRoutes = new Hono<ApiEnv>();

shoppingRoutes.use('/groups/:groupId/shopping', requireSession);
shoppingRoutes.use('/groups/:groupId/shopping/*', requireSession);

shoppingRoutes.get('/groups/:groupId/shopping', async (c) => c.json<ShoppingListResponse>(await shoppingList(c.get('deps'), c.get('user'), intParam(c, 'groupId'))));

shoppingRoutes.post('/groups/:groupId/shopping', async (c) => {
  const { name } = await readBody(c, schemas.addShoppingItem);
  return c.json<ShoppingListResponse>(await addShoppingItem(c.get('deps'), c.get('user'), intParam(c, 'groupId'), name), 201);
});

shoppingRoutes.patch('/groups/:groupId/shopping/:itemId', async (c) => {
  const { bought } = await readBody(c, schemas.markShoppingItem);
  return c.json<ShoppingListResponse>(await markShoppingItem(c.get('deps'), c.get('user'), intParam(c, 'groupId'), intParam(c, 'itemId'), bought));
});

shoppingRoutes.delete('/groups/:groupId/shopping/:itemId', async (c) =>
  c.json<ShoppingListResponse>(await removeShoppingItem(c.get('deps'), c.get('user'), intParam(c, 'groupId'), intParam(c, 'itemId'))),
);

shoppingRoutes.post('/groups/:groupId/shopping/clear-bought', async (c) =>
  c.json<ShoppingListResponse>(await clearBoughtItems(c.get('deps'), c.get('user'), intParam(c, 'groupId'))),
);

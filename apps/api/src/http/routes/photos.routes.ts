import { Hono } from 'hono';
import { PHOTO_MAX_BYTES, photoUrl, type MeResponse, type PhotoResponse } from '@rachadinha/shared';
import { toUserView } from '../../application/use-cases/auth.use-cases';
import { readPhoto, removeGroupPhoto, removeMyPhoto, setGroupPhoto, setMyPhoto } from '../../application/use-cases/photos.use-cases';
import { invalid } from '../../domain/domain-error';
import type { ApiContext, ApiEnv } from '../http-context';
import { requireSession } from '../middleware/session';
import { intParam } from '../request-parsing';

export const photoRoutes = new Hono<ApiEnv>();

/** Reads the "file" field of a multipart upload, refusing anything larger than a resized photo. */
async function uploadedBytes(c: ApiContext) {
  const length = Number(c.req.header('content-length') ?? 0);
  if (length > PHOTO_MAX_BYTES + 16 * 1024) throw invalid('A foto ficou grande demais. Tente outra.', 'photoSize');
  let form: FormData;
  try {
    form = await c.req.formData();
  } catch {
    throw invalid('Não foi possível ler a foto enviada.', 'photoForm');
  }
  const file = form.get('file');
  if (!(file instanceof File)) throw invalid('Escolha uma foto.', 'photoFile');
  return new Uint8Array(await file.arrayBuffer());
}

// Tokens are random and change on every upload, so the browser can keep the image for a year.
// Public on purpose: the invite page shows the faces before the person logs in, like it shows the names.
photoRoutes.get('/photos/:token', async (c) => {
  const photo = await readPhoto(c.get('deps'), c.req.param('token'));
  return c.body(photo.bytes, 200, {
    'Content-Type': photo.mimeType,
    'Cache-Control': 'private, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
  });
});

photoRoutes.put('/me/photo', requireSession, async (c) => {
  const user = await setMyPhoto(c.get('deps'), c.get('user'), await uploadedBytes(c));
  return c.json<MeResponse>({ user: toUserView(user) });
});

photoRoutes.delete('/me/photo', requireSession, async (c) => {
  const user = await removeMyPhoto(c.get('deps'), c.get('user'));
  return c.json<MeResponse>({ user: toUserView(user) });
});

photoRoutes.put('/groups/:groupId/photo', requireSession, async (c) => {
  const token = await setGroupPhoto(c.get('deps'), c.get('user'), intParam(c, 'groupId'), await uploadedBytes(c));
  return c.json<PhotoResponse>({ url: photoUrl(token) });
});

photoRoutes.delete('/groups/:groupId/photo', requireSession, async (c) => {
  await removeGroupPhoto(c.get('deps'), c.get('user'), intParam(c, 'groupId'));
  return c.json<PhotoResponse>({ url: null });
});

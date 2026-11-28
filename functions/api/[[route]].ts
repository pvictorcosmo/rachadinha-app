import { handle } from 'hono/cloudflare-pages';
import { api } from '@rachadinha/api';

/** Every /api/* request is handled by the Hono app in apps/api. */
export const onRequest = handle(api);

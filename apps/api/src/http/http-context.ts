import type { Context } from 'hono';
import type { Dependencies } from '../application/ports/dependencies';
import type { User } from '../domain/entities';
import type { CloudflareEnv } from '../infrastructure/container';

/** Hono generics shared by every route: Cloudflare bindings + per-request variables. */
export type ApiEnv = {
  Bindings: CloudflareEnv;
  Variables: { deps: Dependencies; user: User };
};

export type ApiContext = Context<ApiEnv>;

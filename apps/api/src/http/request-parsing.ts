import { z } from 'zod';
import { CATEGORIES, PIX_KEY_TYPES, SPLIT_MODES, type SplitMode } from '@rachadinha/shared';
import { invalid } from '../domain/domain-error';
import type { ApiContext } from './http-context';

/** Request bodies, validated at the edge. Business rules stay in the use cases. */

const id = z.number().int().positive();
const cents = z.number().int().positive().max(100_000_000);

export const schemas = {
  signup: z.object({ name: z.string().max(60), email: z.string().max(120), password: z.string().max(200) }),
  login: z.object({ email: z.string().max(120), password: z.string().max(200) }),
  changePassword: z.object({ currentPassword: z.string().max(200).optional(), newPassword: z.string().max(200) }),
  updateMe: z.object({
    phone: z.string().max(30).nullable().optional(),
    name: z.string().max(60).optional(),
    pixKey: z.string().max(100).nullable().optional(),
    pixKeyType: z.enum(PIX_KEY_TYPES as [string, ...string[]]).nullable().optional(),
    avatarIcon: z.string().max(32).nullable().optional(),
  }),
  createGroup: z.object({ name: z.string().max(60), memberNames: z.array(z.string().max(60)).max(50).optional() }),
  updateGroup: z.object({ name: z.string().max(60).optional(), simplifyDebts: z.boolean().optional(), icon: z.string().max(32).nullable().optional() }),
  addMember: z.object({ name: z.string().max(60) }),
  joinGroup: z.object({ memberId: id.optional(), name: z.string().max(60).optional(), password: z.string().max(200).optional() }),
  recoverGuest: z.object({ password: z.string().min(1).max(200) }),
  guestPassword: z.object({ password: z.string().min(8).max(200) }),
  createExpense: z.object({
    description: z.string().max(80),
    amountCents: cents,
    quantity: z.number().int().min(1).max(100_000).optional(),
    unitPriceCents: cents.nullable().optional(),
    spentOn: z.string().optional(),
    category: z.enum(CATEGORIES).optional(),
    payers: z.array(z.object({ memberId: id, cents })).max(50).default([]),
    splitMode: z.enum(SPLIT_MODES as [SplitMode, ...SplitMode[]]),
    everyone: z.boolean().default(false),
    participants: z.array(z.object({ memberId: id, value: z.number().int().min(0).max(100_000_000) })).max(100).default([]),
    receiptId: z.string().regex(/^[a-z0-9]{32}$/).optional(),
  }),
  updateExpense: z.object({
    description: z.string().max(80),
    amountCents: cents,
    quantity: z.number().int().min(1).max(100_000).optional(),
    unitPriceCents: cents.nullable().optional(),
    spentOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    category: z.enum(CATEGORIES),
    payers: z.array(z.object({ memberId: id, cents })).max(50),
    splitMode: z.enum(SPLIT_MODES as [SplitMode, ...SplitMode[]]),
    everyone: z.boolean(),
    participants: z.array(z.object({ memberId: id, value: z.number().int().min(0).max(100_000_000) })).max(100),
  }),
  pushSubscription: z.object({
    endpoint: z.string().url().max(2048),
    expirationTime: z.number().nullable(),
    keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(200) }),
  }),
  removePushSubscription: z.object({ endpoint: z.string().url().max(2048) }),
  reminder: z.object({ targetMemberId: id }),
  addShoppingItem: z.object({ name: z.string().max(120) }),
  markShoppingItem: z.object({ bought: z.boolean() }),
  comment: z.object({ body: z.string().max(500) }),
  settlement: z.object({ fromMemberId: id, toMemberId: id, amountCents: cents, method: z.enum(['pix', 'cash']) }),
  expenseAssistant: z.object({ text: z.string().trim().min(1).max(500) }),
  balanceExplanation: z.object({}),
};

/** Parses a JSON body with a schema; any problem becomes a friendly 400. */
export async function readBody<T extends z.ZodType>(c: ApiContext, schema: T): Promise<z.infer<T>> {
  const raw = await c.req.json().catch(() => undefined);
  const result = schema.safeParse(raw);
  if (!result.success) throw invalid('Alguns dados vieram errados. Confira e tente de novo.', 'body');
  return result.data;
}

export function intParam(c: ApiContext, name: string): number {
  const value = Number(c.req.param(name));
  if (!Number.isInteger(value) || value < 1) throw invalid('Endereço inválido.', 'param');
  return value;
}

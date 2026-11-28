import { beforeEach, describe, expect, it } from 'vitest';
import type { GroupDetail, HomeResponse, InviteView } from '@rachadinha/shared';
import { createHarness, type Harness } from './harness';

const VICTOR = '5585988124410';
const ANA = '5585999990001';
const DIEGO = '5585999990003';

let h: Harness;
beforeEach(() => {
  h = createHarness();
});

async function groupWith(cookie: string, memberNames: string[]) {
  const created = await h.call<{ id: number }>('/groups', { json: { name: 'República Casa Amarela', memberNames }, cookie });
  const detail = await h.call<GroupDetail>(`/groups/${created.data.id}`, { cookie });
  const byName = Object.fromEntries(detail.data.members.map((m) => [m.isMe ? 'me' : m.name, m.id]));
  return { id: created.data.id, detail: detail.data, byName };
}

describe('login with a WhatsApp code', () => {
  it('sends the code as a template and creates the account on first login', async () => {
    const asked = await h.call('/auth/code', { json: { phone: '(85) 9 8812-4410' } });
    expect(asked.data).toEqual({ phone: VICTOR, isNewUser: true });
    const sent = h.whatsapp.sent.at(-1)!;
    expect(sent).toMatchObject({ kind: 'template', to: VICTOR, template: 'codigo_de_acesso' });
    const code = sent.kind === 'template' ? sent.params[0] : '';
    expect(code).toMatch(/^\d{6}$/);

    expect((await h.call('/auth/verify', { json: { phone: VICTOR, code: '000000', name: 'Victor' } })).status).toBe(400);
    expect((await h.call('/auth/verify', { json: { phone: VICTOR, code } })).data.code).toBe('nameRequired');

    const ok = await h.call('/auth/verify', { json: { phone: VICTOR, code, name: 'Victor Cosmo' } });
    expect(ok.status).toBe(200);
    expect(ok.cookie).toMatch(/^rch_session=/);
    const me = await h.call('/me', { cookie: ok.cookie });
    expect(me.data.user).toMatchObject({ name: 'Victor Cosmo', phone: VICTOR });
  });

  it('refuses a second code right away and protected routes without session', async () => {
    await h.call('/auth/code', { json: { phone: VICTOR } });
    expect((await h.call('/auth/code', { json: { phone: VICTOR } })).status).toBe(429);
    expect((await h.call('/home')).status).toBe(401);
  });
});

describe('"todo o grupo"', () => {
  it('splits among everyone and includes people who join later', async () => {
    const victor = await h.login(VICTOR, 'Victor Cosmo');
    const group = await groupWith(victor, ['Ana Lima', 'Bruno Almeida']);
    const created = await h.call(`/groups/${group.id}/expenses`, {
      cookie: victor,
      json: { description: 'Leite', amountCents: 12000, splitMode: 'equal', everyone: true, payers: [], participants: [] },
    });
    expect(created.status).toBe(201);

    let detail = (await h.call<GroupDetail>(`/groups/${group.id}`, { cookie: victor })).data;
    expect(detail.myBalanceCents).toBe(8000); // paid 120, share 40

    // Diego joins through the invite link as someone new → the same expense is now split by 4.
    const diego = await h.login(DIEGO, 'Diego Rocha');
    const invite = (await h.call<InviteView>(`/invites/${detail.inviteToken}`, { cookie: diego })).data;
    expect(invite).toMatchObject({ groupName: 'República Casa Amarela', alreadyMember: false });
    await h.call(`/invites/${detail.inviteToken}/join`, { cookie: diego, json: {} });

    detail = (await h.call<GroupDetail>(`/groups/${group.id}`, { cookie: victor })).data;
    expect(detail.members).toHaveLength(4);
    expect(detail.myBalanceCents).toBe(9000);
    expect(detail.members.find((m) => m.name === 'Diego Rocha')?.balanceCents).toBe(-3000);
    expect(detail.members.reduce((s, m) => s + m.balanceCents, 0)).toBe(0);
  });

  it('a fixed list does not change when someone joins', async () => {
    const victor = await h.login(VICTOR, 'Victor Cosmo');
    const group = await groupWith(victor, ['Ana Lima']);
    await h.call(`/groups/${group.id}/expenses`, {
      cookie: victor,
      json: {
        description: 'Pizza',
        amountCents: 9000,
        splitMode: 'equal',
        everyone: false,
        participants: [
          { memberId: group.byName.me, value: 1 },
          { memberId: group.byName['Ana Lima'], value: 1 },
        ],
      },
    });
    await h.call(`/groups/${group.id}/members`, { cookie: victor, json: { name: 'Bruno' } });
    const detail = (await h.call<GroupDetail>(`/groups/${group.id}`, { cookie: victor })).data;
    expect(detail.myBalanceCents).toBe(4500);
  });
});

describe('expenses, payments and Pix', () => {
  it('validates the split', async () => {
    const victor = await h.login(VICTOR, 'Victor Cosmo');
    const group = await groupWith(victor, ['Ana Lima']);
    const wrong = await h.call(`/groups/${group.id}/expenses`, {
      cookie: victor,
      json: { description: 'Mercado', amountCents: 10000, splitMode: 'exact', everyone: false, participants: [{ memberId: group.byName.me, value: 9000 }] },
    });
    expect(wrong.status).toBe(400);
    expect(wrong.data.code).toBe('split_exactMismatch');
  });

  it('records a payment, simplifies, builds Pix and works across home', async () => {
    const victor = await h.login(VICTOR, 'Victor Cosmo');
    const group = await groupWith(victor, ['Ana Lima']);
    const ana = await h.login(ANA, 'Ana');
    const invite = (await h.call<GroupDetail>(`/groups/${group.id}`, { cookie: victor })).data.inviteToken;
    await h.call(`/invites/${invite}/join`, { cookie: ana, json: { memberId: group.byName['Ana Lima'] } });

    await h.call(`/groups/${group.id}/expenses`, {
      cookie: victor,
      json: {
        description: 'Aluguel',
        amountCents: 300000,
        splitMode: 'shares',
        everyone: false,
        participants: [
          { memberId: group.byName.me, value: 2 },
          { memberId: group.byName['Ana Lima'], value: 1 },
        ],
      },
    });
    let detail = (await h.call<GroupDetail>(`/groups/${group.id}`, { cookie: ana })).data;
    expect(detail.myBalanceCents).toBe(-100000);
    expect(detail.transfers).toEqual([{ fromMemberId: group.byName['Ana Lima'], toMemberId: group.byName.me, cents: 100000 }]);

    const noKey = await h.call(`/groups/${group.id}/pix?to=${group.byName.me}&amount=100000`, { cookie: ana });
    expect(noKey.data.code).toBe('noPixKey');
    await h.call('/me', { method: 'PATCH', cookie: victor, json: { pixKey: 'victor@email.com', pixKeyType: 'email' } });
    const pix = await h.call(`/groups/${group.id}/pix?to=${group.byName.me}&amount=100000`, { cookie: ana });
    expect(pix.data.copyPaste).toContain('0116victor@email.com');
    expect(pix.data.copyPaste).toContain('54071000.00');

    await h.call(`/groups/${group.id}/settlements`, {
      cookie: ana,
      json: { fromMemberId: group.byName['Ana Lima'], toMemberId: group.byName.me, amountCents: 100000, method: 'pix' },
    });
    detail = (await h.call<GroupDetail>(`/groups/${group.id}`, { cookie: ana })).data;
    expect(detail.myBalanceCents).toBe(0);
    expect(detail.transfers).toEqual([]);

    const home = (await h.call<HomeResponse>('/home', { cookie: victor })).data;
    expect(home.totals).toEqual({ netCents: 0, owedToMeCents: 0, iOweCents: 0 });
    const activity = (await h.call<any[]>('/activity', { cookie: victor })).data;
    expect(activity[0]).toMatchObject({ kind: 'settlement_added', actorName: 'Ana Lima', myEffectCents: -100000 });
  });

  it('shows the detail with comments and lets a member delete', async () => {
    const victor = await h.login(VICTOR, 'Victor Cosmo');
    const group = await groupWith(victor, ['Ana Lima']);
    const created = await h.call<{ id: number }>(`/groups/${group.id}/expenses`, {
      cookie: victor,
      json: { description: 'Gás', amountCents: 12800, splitMode: 'equal', everyone: true },
    });
    await h.call(`/groups/${group.id}/expenses/${created.data.id}/comments`, { cookie: victor, json: { body: 'Botijão novo' } });
    const detail = await h.call(`/groups/${group.id}/expenses/${created.data.id}`, { cookie: victor });
    expect(detail.data.shares.map((s: { cents: number }) => s.cents)).toEqual([6400, 6400]);
    expect(detail.data.comments[0]).toMatchObject({ name: 'Você', body: 'Botijão novo' });

    await h.call(`/groups/${group.id}/expenses/${created.data.id}`, { method: 'DELETE', cookie: victor });
    expect((await h.call<GroupDetail>(`/groups/${group.id}`, { cookie: victor })).data.myBalanceCents).toBe(0);
  });

  it('hides groups from people outside them', async () => {
    const victor = await h.login(VICTOR, 'Victor Cosmo');
    const group = await groupWith(victor, []);
    const stranger = await h.login(DIEGO, 'Diego');
    expect((await h.call(`/groups/${group.id}`, { cookie: stranger })).status).toBe(404);
  });
});

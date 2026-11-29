import { beforeEach, describe, expect, it } from 'vitest';
import type { GroupDetail, HomeResponse, InviteView } from '@rachadinha/shared';
import type { AiAssistantGateway, NotificationGateway, ReceiptGateway } from '../src/application/ports/dependencies';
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

describe('edição e exclusão de grupos', () => {
  it('permite editar o nome ao criador, sair a participantes e excluir os dados ao criador', async () => {
    const owner = await h.login(VICTOR, 'Victor Cosmo');
    const group = await groupWith(owner, ['Ana Lima']);
    const token = group.detail.inviteToken;
    expect(group.detail.createdByMe).toBe(true);

    const renamed = await h.call(`/groups/${group.id}`, { method: 'PATCH', cookie: owner, json: { name: 'Casa Nova' } });
    expect(renamed.status).toBe(200);
    expect((await h.call<GroupDetail>(`/groups/${group.id}`, { cookie: owner })).data.name).toBe('Casa Nova');

    const member = await h.login(ANA, 'Ana Lima');
    await h.call(`/invites/${token}/join`, { cookie: member, json: { memberId: group.byName['Ana Lima'] } });
    expect((await h.call<GroupDetail>(`/groups/${group.id}`, { cookie: member })).data.createdByMe).toBe(false);
    expect((await h.call(`/groups/${group.id}`, { method: 'PATCH', cookie: member, json: { name: 'Nome indevido' } })).status).toBe(403);
    expect((await h.call(`/groups/${group.id}`, { method: 'DELETE', cookie: member })).status).toBe(403);

    const ownerGroup = (await h.call<GroupDetail>(`/groups/${group.id}`, { cookie: owner })).data;
    const added = await h.call<{ id: number }>(`/groups/${group.id}/expenses`, {
      cookie: owner,
      json: {
        description: 'Despesa para excluir',
        amountCents: 5000,
        splitMode: 'equal',
        everyone: true,
        payers: [{ memberId: ownerGroup.meMemberId, cents: 5000 }],
        participants: [],
      },
    });
    await h.call(`/groups/${group.id}/expenses/${added.data.id}/comments`, { cookie: member, json: { body: 'Comentário do grupo' } });

    expect((await h.call(`/groups/${group.id}/leave`, { cookie: member, json: {} })).status).toBe(200);
    expect((await h.call(`/groups/${group.id}`, { cookie: member })).status).toBe(404);
    const afterLeave = (await h.call<GroupDetail>(`/groups/${group.id}`, { cookie: owner })).data;
    expect(afterLeave.members.find((m) => m.name === 'Ana Lima')).toMatchObject({ hasAccount: false });

    expect((await h.call(`/groups/${group.id}`, { method: 'DELETE', cookie: owner })).status).toBe(200);
    expect((await h.call(`/groups/${group.id}`, { cookie: owner })).status).toBe(404);
    expect((await h.call(`/invites/${token}`)).status).toBe(404);
    expect((await h.call('/home', { cookie: owner })).data.groups).toHaveLength(0);
  });

  it('não permite ao criador sair sem excluir o grupo', async () => {
    const owner = await h.login(VICTOR, 'Victor Cosmo');
    const group = await groupWith(owner, []);
    const left = await h.call(`/groups/${group.id}/leave`, { cookie: owner, json: {} });
    expect(left.status).toBe(403);
    expect(left.data.code).toBe('groupCreatorCannotLeave');
  });
});

describe('login with e-mail and password', () => {
  it('creates the account, logs in and out, and refuses wrong passwords', async () => {
    const created = await h.call('/auth/signup', { json: { name: ' Victor  Cosmo ', email: 'Victor@Email.com', password: 'minha-senha' } });
    expect(created.status).toBe(201);
    expect(created.data.user).toMatchObject({ name: 'Victor Cosmo', email: 'victor@email.com', hasPassword: true, phone: null });
    expect(created.cookie).toMatch(/^rch_session=/);

    expect((await h.call('/auth/signup', { json: { name: 'Outro', email: 'victor@email.com', password: 'outra-senha' } })).data.code).toBe('emailTaken');
    expect((await h.call('/auth/signup', { json: { name: 'Ana', email: 'ana@email.com', password: 'curta' } })).data.code).toBe('password');
    expect((await h.call('/auth/signup', { json: { name: 'Ana', email: 'nao-e-email', password: 'senha-longa' } })).data.code).toBe('email');

    const wrong = await h.call('/auth/login', { json: { email: 'victor@email.com', password: 'errada-123' } });
    expect(wrong.status).toBe(401);
    expect(wrong.data.message).toBe('E-mail ou senha errados. Confira e tente de novo.');
    const unknown = await h.call('/auth/login', { json: { email: 'ninguem@email.com', password: 'errada-123' } });
    expect(unknown.data.message).toBe(wrong.data.message);

    const ok = await h.call('/auth/login', { json: { email: 'VICTOR@email.com', password: 'minha-senha' } });
    expect(ok.status).toBe(200);
    expect((await h.call('/me', { cookie: ok.cookie })).data.user.email).toBe('victor@email.com');
  });

  it('blocks after 10 wrong passwords for 15 minutes', async () => {
    await h.call('/auth/signup', { json: { name: 'Victor', email: 'v@email.com', password: 'minha-senha' } });
    for (let i = 0; i < 10; i++) await h.call('/auth/login', { json: { email: 'v@email.com', password: 'errada-123' } });
    expect((await h.call('/auth/login', { json: { email: 'v@email.com', password: 'minha-senha' } })).status).toBe(429);
  });

  it('changes the password only with the current one', async () => {
    const { cookie } = await h.call('/auth/signup', { json: { name: 'Victor', email: 'v@email.com', password: 'minha-senha' } });
    expect((await h.call('/auth/password', { cookie, json: { currentPassword: 'errada', newPassword: 'nova-senha-1' } })).data.code).toBe('currentPassword');
    expect((await h.call('/auth/password', { cookie, json: { currentPassword: 'minha-senha', newPassword: 'nova-senha-1' } })).status).toBe(200);
    expect((await h.call('/auth/login', { json: { email: 'v@email.com', password: 'nova-senha-1' } })).status).toBe(200);
  });

  it('protects routes without session and tells which login options exist', async () => {
    expect((await h.call('/home')).status).toBe(401);
    expect((await h.call('/auth/options')).data).toEqual({ google: false, whatsappBot: true });
  });
});

describe('Entrar com Google', () => {
  const google = {
    authorizationUrl: (state: string, redirectUri: string) => `https://accounts.google.com/auth?state=${state}&redirect_uri=${encodeURIComponent(redirectUri)}`,
    exchangeCode: async (code: string) => ({ sub: `sub-${code}`, email: 'victor@gmail.com', emailVerified: true, name: 'Victor Cosmo' }),
  };

  it('creates the account, then links Google to an existing e-mail account', async () => {
    const hg = createHarness({ google });
    // An account made with e-mail and password, same address as the Google account.
    await hg.call('/auth/signup', { json: { name: 'Victor', email: 'victor@gmail.com', password: 'minha-senha' } });

    const start = await hg.call('/auth/google?depois=%2Fconvite%2Fabc');
    expect(start.status).toBe(302);
    const oauthCookie = start.cookie!;
    const state = decodeURIComponent(oauthCookie.slice('rch_oauth='.length)).split('|')[0];

    const wrongState = await hg.call(`/auth/google/callback?code=1&state=errado`, { cookie: oauthCookie });
    expect(wrongState.status).toBe(302);

    const callback = await hg.call(`/auth/google/callback?code=1&state=${state}`, { cookie: oauthCookie });
    expect(callback.status).toBe(302);
    const session = callback.cookie!;
    expect(session).toMatch(/^rch_session=/);
    const me = (await hg.call('/me', { cookie: session })).data.user;
    expect(me).toMatchObject({ email: 'victor@gmail.com', name: 'Victor', hasPassword: true });
  });

  it('is off when not configured', async () => {
    expect((await h.call('/auth/google')).status).toBe(400);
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

describe('convite sem cadastro', () => {
  it('entra pelo nome, usa apenas o grupo convidado e pode criar uma conta depois', async () => {
    const owner = await h.login(VICTOR, 'Victor Cosmo');
    const invitedGroup = await groupWith(owner, ['Paulo']);
    const token = invitedGroup.detail.inviteToken;
    expect((await h.call<InviteView>(`/invites/${token}`)).data.alreadyMember).toBe(false);
    const guestPassword = 'senha-paulo-segura';

    const joined = await h.call(`/invites/${token}/join`, {
      json: { memberId: invitedGroup.byName.Paulo, password: guestPassword },
    });
    expect(joined.status).toBe(200);
    expect(joined.cookie).toMatch(/^rch_session=/);
    const guestCookie = joined.cookie!;
    expect((await h.call('/me', { cookie: guestCookie })).data.user).toMatchObject({
      name: 'Paulo',
      email: '',
      hasPassword: false,
      isGuest: true,
    });
    const inviteAfterJoin = (await h.call<InviteView>(`/invites/${token}`)).data;
    expect(inviteAfterJoin.members.find((member) => member.name === 'Paulo')).toMatchObject({ hasAccount: false, claimed: true });

    const guestGroup = await h.call<GroupDetail>(`/groups/${invitedGroup.id}`, { cookie: guestCookie });
    expect(guestGroup.status).toBe(200);
    expect(guestGroup.data.members.find((member) => member.isMe)).toMatchObject({ hasAccount: false });
    const guestMemberId = guestGroup.data.meMemberId;
    expect(
      (
        await h.call(`/groups/${invitedGroup.id}/expenses`, {
          cookie: guestCookie,
          json: {
            description: 'Café',
            amountCents: 1000,
            splitMode: 'equal',
            everyone: true,
            payers: [{ memberId: guestMemberId, cents: 1000 }],
            participants: [],
          },
        })
      ).status,
    ).toBe(201);

    expect((await h.call(`/invites/${token}/recover`, { json: { password: 'senha-incorreta' } })).status).toBe(401);
    const recovered = await h.call(`/invites/${token}/recover`, { json: { password: guestPassword } });
    expect(recovered.status).toBe(200);
    const recoveredGroup = await h.call<GroupDetail>(`/groups/${invitedGroup.id}`, { cookie: recovered.cookie });
    expect(recoveredGroup.data.meMemberId).toBe(guestMemberId);
    expect((await h.call('/guest-password', { cookie: recovered.cookie, json: { password: 'nova-senha-paulo' } })).status).toBe(200);
    expect((await h.call(`/invites/${token}/recover`, { json: { password: guestPassword } })).status).toBe(401);
    expect((await h.call(`/invites/${token}/recover`, { json: { password: 'nova-senha-paulo' } })).status).toBe(200);

    const anotherGroup = await groupWith(owner, []);
    expect((await h.call('/groups', { cookie: guestCookie, json: { name: 'Outro grupo' } })).data.code).toBe('guestGroupOnly');
    expect((await h.call(`/invites/${anotherGroup.detail.inviteToken}/join`, { cookie: guestCookie, json: {} })).data.code).toBe('guestGroupOnly');
    expect((await h.call(`/invites/${anotherGroup.detail.inviteToken}/recover`, { json: { password: guestPassword } })).status).toBe(401);
    expect((await h.call(`/groups/${anotherGroup.id}`, { cookie: guestCookie })).status).toBe(404);
    expect((await h.call<HomeResponse>('/home', { cookie: guestCookie })).data.groups).toHaveLength(1);

    const upgraded = await h.call('/auth/signup', {
      cookie: guestCookie,
      json: { name: 'Paulo', email: 'paulo@email.com', password: 'senha-segura-1' },
    });
    expect(upgraded.status).toBe(200);
    expect(upgraded.data.user).toMatchObject({ email: 'paulo@email.com', isGuest: false, hasPassword: true });
    expect((await h.call('/groups', { cookie: guestCookie, json: { name: 'Agora posso criar' } })).status).toBe(201);
    expect((await h.call(`/invites/${token}/recover`, { json: { password: 'nova-senha-paulo' } })).status).toBe(401);
  });

  it('não permite a mesma senha para duas pessoas no mesmo grupo', async () => {
    const owner = await h.login(VICTOR, 'Victor Cosmo');
    const group = await groupWith(owner, []);
    const token = group.detail.inviteToken;
    const first = await h.call(`/invites/${token}/join`, { json: { name: 'Alex', password: 'senha-segura-1' } });
    expect(first.status).toBe(200);

    const duplicate = await h.call(`/invites/${token}/join`, { json: { name: 'Bruna', password: 'senha-segura-1' } });
    expect(duplicate.data.code).toBe('guestPasswordTaken');
  });

  it('limita tentativas de recuperação de senha', async () => {
    const owner = await h.login(VICTOR, 'Victor Cosmo');
    const group = await groupWith(owner, []);
    const token = group.detail.inviteToken;
    await h.call(`/invites/${token}/join`, { json: { name: 'Ana', password: 'senha-segura-1' } });

    for (let attempt = 0; attempt < 10; attempt++) {
      expect((await h.call(`/invites/${token}/recover`, { json: { password: 'senha-errada-1' } })).status).toBe(401);
    }
    expect((await h.call(`/invites/${token}/recover`, { json: { password: 'senha-segura-1' } })).status).toBe(429);
  });

  it('pede um nome quando a pessoa não aparece na lista', async () => {
    const owner = await h.login(VICTOR, 'Victor Cosmo');
    const group = await groupWith(owner, []);
    expect((await h.call(`/invites/${group.detail.inviteToken}/join`, { json: { name: 'Ana', password: 'curta' } })).data.code).toBe('password');
    const joined = await h.call(`/invites/${group.detail.inviteToken}/join`, { json: { name: '  Ana  ', password: 'senha-segura-1' } });
    expect(joined.status).toBe(200);
    expect((await h.call('/me', { cookie: joined.cookie })).data.user).toMatchObject({ name: 'Ana', isGuest: true });
  });
});

describe('expenses, payments and Pix', () => {
  it('stores quantities and unit prices while keeping the expense total as the ledger amount', async () => {
    const victor = await h.login(VICTOR, 'Victor Cosmo');
    const group = await groupWith(victor, ['Ana Lima']);
    const created = await h.call<{ id: number }>(`/groups/${group.id}/expenses`, {
      cookie: victor,
      json: {
        description: 'Creme de Leite',
        amountCents: 2340,
        quantity: 6,
        unitPriceCents: 390,
        splitMode: 'equal',
        everyone: true,
        participants: [],
      },
    });
    expect(created.status).toBe(201);
    const expense = await h.call(`/groups/${group.id}/expenses/${created.data.id}`, { cookie: victor });
    expect(expense.data).toMatchObject({
      description: 'Creme de Leite',
      amountCents: 2340,
      quantity: 6,
      unitPriceCents: 390,
    });
    const groupAfterCreate = await h.call<GroupDetail>(`/groups/${group.id}`, { cookie: victor });
    expect(groupAfterCreate.data.expenses[0]).toMatchObject({ amountCents: 2340, quantity: 6, unitPriceCents: 390 });

    const invalidPrice = await h.call(`/groups/${group.id}/expenses`, {
      cookie: victor,
      json: {
        description: 'Preço inconsistente',
        amountCents: 2340,
        quantity: 6,
        unitPriceCents: 400,
        splitMode: 'equal',
        everyone: true,
        participants: [],
      },
    });
    expect(invalidPrice.status).toBe(400);
    expect(invalidPrice.data.code).toBe('unitPrice');

    await h.call(`/groups/${group.id}/expenses/${created.data.id}`, {
      method: 'PATCH',
      cookie: victor,
      json: {
        description: 'Creme de Leite',
        amountCents: 2400,
        quantity: 6,
        unitPriceCents: 400,
        spentOn: '2026-11-28',
        category: 'mercado',
        payers: [],
        splitMode: 'equal',
        everyone: true,
        participants: [],
      },
    });
    const edited = await h.call(`/groups/${group.id}/expenses/${created.data.id}`, { cookie: victor });
    expect(edited.data).toMatchObject({ amountCents: 2400, quantity: 6, unitPriceCents: 400 });
  });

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

    const creditorCannotRecordPayment = await h.call(`/groups/${group.id}/settlements`, {
      cookie: victor,
      json: { fromMemberId: group.byName['Ana Lima'], toMemberId: group.byName.me, amountCents: 100000, method: 'pix' },
    });
    expect(creditorCannotRecordPayment.status).toBe(400);
    expect(creditorCannotRecordPayment.data.code).toBe('settlementPayer');

    const paid = await h.call(`/groups/${group.id}/settlements`, {
      cookie: ana,
      json: { fromMemberId: group.byName['Ana Lima'], toMemberId: group.byName.me, amountCents: 100000, method: 'pix' },
    });
    expect(paid.status).toBe(201);
    const duplicate = await h.call(`/groups/${group.id}/settlements`, {
      cookie: ana,
      json: { fromMemberId: group.byName['Ana Lima'], toMemberId: group.byName.me, amountCents: 100000, method: 'pix' },
    });
    expect(duplicate.status).toBe(400);
    expect(duplicate.data.code).toBe('settlementNotOwed');
    detail = (await h.call<GroupDetail>(`/groups/${group.id}`, { cookie: ana })).data;
    expect(detail.myBalanceCents).toBe(0);
    expect(detail.transfers).toEqual([]);

    const home = (await h.call<HomeResponse>('/home', { cookie: victor })).data;
    expect(home.totals).toEqual({ netCents: 0, owedToMeCents: 0, iOweCents: 0 });
    const activity = (await h.call<any[]>('/activity', { cookie: victor })).data;
    expect(activity[0]).toMatchObject({ kind: 'settlement_added', actorName: 'Ana Lima', myEffectCents: -100000 });
  });

  it('creates AI expense drafts and explains the balance from verified ledger facts', async () => {
    let receivedDraftContext: { text: string; members: { id: number; name: string }[]; meMemberId: number } | undefined;
    let receivedBalanceFacts: Parameters<AiAssistantGateway['explainBalance']>[0] | undefined;
    const aiAssistant: AiAssistantGateway = {
      draftExpense: async (text, members, meMemberId) => {
        receivedDraftContext = { text, members, meMemberId };
        const ana = members.find((member) => member.name === 'Ana Lima');
        return {
          description: 'Mercado',
          amountCents: 8600,
          quantity: 1,
          unitPriceCents: null,
          category: 'mercado',
          payerMemberIds: [meMemberId],
          participantMemberIds: [meMemberId, ana!.id],
          everyone: false,
          confidence: 0.94,
          note: null,
        };
      },
      explainBalance: async (facts) => {
        receivedBalanceFacts = facts;
        return 'Você pagou mais do que sua parte nas despesas listadas; por isso tem a receber.';
      },
    };
    h = createHarness({ aiAssistant });
    const victor = await h.login(VICTOR, 'Victor Cosmo');
    const group = await groupWith(victor, ['Ana Lima']);

    const draft = await h.call(`/groups/${group.id}/expenses/draft`, {
      cookie: victor,
      json: { text: 'paguei 86 no mercado, divide comigo e Ana' },
    });
    expect(draft.status).toBe(200);
    expect(draft.data).toMatchObject({
      description: 'Mercado',
      amountCents: 8600,
      quantity: 1,
      unitPriceCents: null,
      category: 'mercado',
      participantMemberIds: [group.byName.me, group.byName['Ana Lima']],
      everyone: false,
    });
    expect(receivedDraftContext).toMatchObject({
      text: 'paguei 86 no mercado, divide comigo e Ana',
      meMemberId: group.byName.me,
    });

    await h.call(`/groups/${group.id}/expenses`, {
      cookie: victor,
      json: {
        description: 'Mercado',
        amountCents: 8600,
        splitMode: 'equal',
        everyone: false,
        payers: [{ memberId: group.byName.me, cents: 8600 }],
        participants: [{ memberId: group.byName.me, value: 1 }, { memberId: group.byName['Ana Lima'], value: 1 }],
      },
    });
    const explanation = await h.call(`/groups/${group.id}/balance/explanation`, { cookie: victor, json: {} });
    expect(explanation.status).toBe(200);
    expect(explanation.data).toMatchObject({
      balanceCents: 4300,
      explanation: 'Você pagou mais do que sua parte nas despesas listadas; por isso tem a receber.',
      totals: { expenseEffectCents: 4300, paymentsMadeCents: 0, paymentsReceivedCents: 0 },
      expenses: [{ description: 'Mercado', amountCents: 8600, effectCents: 4300 }],
    });
    expect(receivedBalanceFacts).toMatchObject({
      balanceCents: 4300,
      expenseEffectCents: 4300,
      paymentsMadeCents: 0,
      paymentsReceivedCents: 0,
    });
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

  it('updates an expense and records its description, new value and balance impact', async () => {
    const victor = await h.login(VICTOR, 'Victor Cosmo');
    const group = await groupWith(victor, ['Ana Lima']);
    const ana = await h.login(ANA, 'Ana');
    const invite = (await h.call<GroupDetail>(`/groups/${group.id}`, { cookie: victor })).data.inviteToken;
    await h.call(`/invites/${invite}/join`, { cookie: ana, json: { memberId: group.byName['Ana Lima'] } });
    const created = await h.call<{ id: number }>(`/groups/${group.id}/expenses`, {
      cookie: victor,
      json: {
        description: 'Compra inicial',
        amountCents: 10000,
        splitMode: 'equal',
        everyone: true,
        payers: [{ memberId: group.byName.me, cents: 10000 }],
        participants: [],
      },
    });

    const updated = await h.call(`/groups/${group.id}/expenses/${created.data.id}`, {
      method: 'PATCH',
      cookie: ana,
      json: {
        description: 'Compra Corrigida',
        amountCents: 12000,
        spentOn: '2026-03-01',
        category: 'mercado',
        payers: [{ memberId: group.byName['Ana Lima'], cents: 12000 }],
        splitMode: 'exact',
        everyone: false,
        participants: [
          { memberId: group.byName.me, value: 7000 },
          { memberId: group.byName['Ana Lima'], value: 5000 },
        ],
      },
    });
    expect(updated.status).toBe(200);
    const detail = await h.call(`/groups/${group.id}/expenses/${created.data.id}`, { cookie: victor });
    expect(detail.data).toMatchObject({
      description: 'Compra Corrigida',
      amountCents: 12000,
      spentOn: '2026-03-01',
      category: 'mercado',
      splitMode: 'exact',
      everyone: false,
    });
    expect(detail.data.payers).toMatchObject([{ memberId: group.byName['Ana Lima'], cents: 12000 }]);
    expect((await h.call<GroupDetail>(`/groups/${group.id}`, { cookie: victor })).data.myBalanceCents).toBe(-7000);
    const activity = (await h.call<any[]>('/activity', { cookie: victor })).data;
    expect(activity[0]).toMatchObject({ kind: 'expense_edited', actorName: 'Ana Lima', myEffectCents: -12000 });
    expect(activity[0].text).toContain('Compra Corrigida');
    expect(activity[0].text).toContain('120,00');
  });

  it('sends payment reminders through e-mail and subscribed PWA devices', async () => {
    const sentEmails: { to: string; subject: string; text: string }[] = [];
    const sentPushes: Record<string, string>[] = [];
    const notifications: NotificationGateway = {
      sendEmail: async (to, subject, text) => { sentEmails.push({ to, subject, text }); },
      sendPush: async (_subscription, data) => { sentPushes.push(data); return 201; },
    };
    h = createHarness({
      notifications,
      vars: {
        RESEND_API_KEY: 'test-key',
        RESEND_FROM_EMAIL: 'Rachadinha <notificacoes@example.test>',
        VAPID_PUBLIC_KEY: 'test-public',
        VAPID_PRIVATE_KEY: 'test-private',
      },
    });
    const victor = await h.login(VICTOR, 'Victor Cosmo');
    const group = await groupWith(victor, ['Ana Lima']);
    const ana = await h.login(ANA, 'Ana Lima');
    const invite = (await h.call<GroupDetail>(`/groups/${group.id}`, { cookie: victor })).data.inviteToken;
    await h.call(`/invites/${invite}/join`, { cookie: ana, json: { memberId: group.byName['Ana Lima'] } });
    await h.call(`/groups/${group.id}/expenses`, {
      cookie: victor,
      json: {
        description: 'Jantar',
        amountCents: 8000,
        splitMode: 'equal',
        everyone: true,
        payers: [{ memberId: group.byName.me, cents: 8000 }],
        participants: [],
      },
    });
    await h.call('/notifications/subscriptions', {
      cookie: ana,
      json: {
        endpoint: 'https://fcm.googleapis.com/fcm/send/test-subscription',
        expirationTime: null,
        keys: { p256dh: 'public-key', auth: 'auth-key' },
      },
    });

    const reminder = await h.call<{ emailSent: boolean; pushSent: number; warnings: string[] }>(`/groups/${group.id}/reminders`, {
      cookie: victor,
      json: { targetMemberId: group.byName['Ana Lima'] },
    });
    expect(reminder.status).toBe(200);
    expect(reminder.data).toEqual({ emailSent: true, pushSent: 1, warnings: [] });
    expect(sentEmails[0]).toMatchObject({ to: `${ANA}@teste.dev`, subject: 'Lembrete de acerto · República Casa Amarela' });
    expect(sentEmails[0].text).toContain('40,00');
    expect(sentPushes[0].url).toContain(`/grupos/${group.id}/acertos`);
    expect((await h.call('/notifications/config', { cookie: victor })).data).toMatchObject({ pushEnabled: true, emailEnabled: true });

    await h.call(`/groups/${group.id}/settlements`, {
      cookie: ana,
      json: { fromMemberId: group.byName['Ana Lima'], toMemberId: group.byName.me, amountCents: 4000, method: 'pix' },
    });
    expect((await h.call(`/groups/${group.id}/reminders`, { cookie: victor, json: { targetMemberId: group.byName['Ana Lima'] } })).status).toBe(404);
  });

  it('stores receipt photos privately and links them to expenses after review', async () => {
    const stored = new Map<string, { bytes: Uint8Array; mimeType: string }>();
    let extractedDetails: { bytes: Uint8Array; mimeType: string }[] = [];
    const receiptGateway: ReceiptGateway = {
      store: async (key, bytes, mimeType) => { stored.set(key, { bytes, mimeType }); },
      read: async (key) => {
        const object = stored.get(key);
        if (!object) return null;
        const copy = new ArrayBuffer(object.bytes.byteLength);
        new Uint8Array(copy).set(object.bytes);
        return { body: new Blob([copy]).stream(), mimeType: object.mimeType };
      },
      delete: async (key) => { stored.delete(key); },
      extract: async (_bytes, _mimeType, details = []) => {
        extractedDetails = details;
        return [{ description: 'Arroz', amountCents: 250, category: 'mercado', confidence: 0.96 }];
      },
    };
    h = createHarness({ receiptGateway });
    const victor = await h.login(VICTOR, 'Victor Cosmo');
    const group = await groupWith(victor, ['Ana Lima']);
    const form = new FormData();
    form.set('file', new Blob(['imagem-do-recibo'], { type: 'image/png' }), 'recibo.png');
    form.append('details', new Blob(['detalhe-ampliado'], { type: 'image/jpeg' }), 'detalhe.jpg');
    const extracted = await h.call<{ receiptId: string; items: { description: string; amountCents: number }[] }>(`/groups/${group.id}/receipts/extract`, {
      cookie: victor,
      form,
    });
    expect(extracted.status).toBe(201);
    expect(extracted.data.items).toMatchObject([{ description: 'Arroz', amountCents: 250 }]);
    expect(extractedDetails).toHaveLength(1);
    expect(extractedDetails[0].mimeType).toBe('image/jpeg');
    expect(new TextDecoder().decode(extractedDetails[0].bytes)).toBe('detalhe-ampliado');

    const created = await h.call<{ id: number }>(`/groups/${group.id}/expenses`, {
      cookie: victor,
      json: {
        description: 'Arroz',
        amountCents: 250,
        splitMode: 'equal',
        everyone: false,
        payers: [{ memberId: group.byName.me, cents: 250 }],
        participants: [{ memberId: group.byName.me, value: 1 }],
        receiptId: extracted.data.receiptId,
      },
    });
    const detail = await h.call(`/groups/${group.id}/expenses/${created.data.id}`, { cookie: victor });
    expect(detail.data.receiptId).toBe(extracted.data.receiptId);
    const image = await h.call(`/groups/${group.id}/receipts/${extracted.data.receiptId}/image`, { cookie: victor });
    expect(image.status).toBe(200);
    expect(image.data).toBe('imagem-do-recibo');

    expect((await h.call(`/groups/${group.id}/receipts/${extracted.data.receiptId}`, { method: 'DELETE', cookie: victor })).status).toBe(200);
    expect(stored.size).toBe(0);
    expect((await h.call(`/groups/${group.id}/receipts/${extracted.data.receiptId}/image`, { cookie: victor })).status).toBe(404);
  });

  it('hides groups from people outside them', async () => {
    const victor = await h.login(VICTOR, 'Victor Cosmo');
    const group = await groupWith(victor, []);
    const stranger = await h.login(DIEGO, 'Diego');
    expect((await h.call(`/groups/${group.id}`, { cookie: stranger })).status).toBe(404);
  });
});

describe('session key', () => {
  it('is created once and kept in the database when SESSION_SECRET is not set', async () => {
    const { resolveSessionSecret } = await import('../src/infrastructure/session-secret');
    const { createLocalEnv } = await import('../../../tools/local-runtime/local-env');
    const { env } = createLocalEnv({ vars: { SESSION_SECRET: undefined } });
    const first = await resolveSessionSecret(env);
    expect(first).toMatch(/^[0-9a-f]{96}$/);
    expect(await resolveSessionSecret(env)).toBe(first);
    const row = await env.DATABASE.prepare("SELECT value FROM app_settings WHERE key = 'session_secret'").first<{ value: string }>();
    expect(row?.value).toBe(first);
    expect(await resolveSessionSecret({ ...env, SESSION_SECRET: 'definido' })).toBe('definido');
  });
});

describe('IA: atalhos e conferências', () => {
  const draftStub = (draft: Partial<Awaited<ReturnType<AiAssistantGateway['draftExpense']>>>) => {
    const calls: string[] = [];
    const aiAssistant: AiAssistantGateway = {
      draftExpense: async (text, _members, meMemberId) => {
        calls.push(text);
        return {
          description: 'Item',
          amountCents: null,
          quantity: 1,
          unitPriceCents: null,
          category: 'geral',
          payerMemberIds: [meMemberId],
          participantMemberIds: null,
          everyone: false,
          confidence: 0.95,
          note: null,
          ...draft,
        };
      },
      explainBalance: async () => {
        throw new Error('IA fora do ar');
      },
    };
    return { aiAssistant, calls };
  };

  async function setup(aiAssistant: AiAssistantGateway) {
    h = createHarness({ aiAssistant });
    const victor = await h.login(VICTOR, 'Victor Cosmo');
    const group = await groupWith(victor, ['Ana Lima', 'Diego Rocha']);
    const draft = (text: string) => h.call(`/groups/${group.id}/expenses/draft`, { cookie: victor, json: { text } });
    return { victor, group, draft };
  }

  it('entende frases simples na hora, sem chamar a IA', async () => {
    const stub = draftStub({});
    const { group, draft } = await setup(stub.aiAssistant);

    const everyone = await draft('mercado 240 todos');
    expect(everyone.data).toMatchObject({ description: 'Mercado', amountCents: 24000, category: 'mercado', everyone: true, participantMemberIds: null, source: 'rules' });

    const named = await draft('uber 32 com diego');
    expect(named.data).toMatchObject({
      description: 'Uber',
      amountCents: 3200,
      category: 'transporte',
      everyone: false,
      participantMemberIds: [group.byName.me, group.byName['Diego Rocha']],
      source: 'rules',
    });
    expect(stub.calls).toEqual([]);

    // Quantity, unit prices, "comigo" or someone else paying still go to the AI.
    await draft('R$ 3,90 cada, peguei 6');
    await draft('Ana pagou 50 no gás');
    await draft('pizza 90 com carla');
    expect(stub.calls).toHaveLength(3);
  });

  it('avisa quando o valor da IA não aparece no texto', async () => {
    const stub = draftStub({ description: 'Mercado', amountCents: 9900 });
    const { draft } = await setup(stub.aiAssistant);
    const result = await draft('paguei 86 no mercado, divide comigo e Ana');
    expect(result.data.confidence).toBeLessThanOrEqual(0.4);
    expect(result.data.note).toContain('Confira o valor');
    expect(result.data.source).toBe('ai');
  });

  it('aceita total calculado por unidade e tira da divisão quem não foi citado', async () => {
    const stub = draftStub({ description: 'Creme de Leite', amountCents: 2340, quantity: 6, unitPriceCents: 390 });
    const { draft } = await setup(stub.aiAssistant);
    const ok = await draft('R$ 3,90 cada, peguei 6');
    expect(ok.data.note).toBeNull();
    expect(ok.data.confidence).toBe(0.95);

    // The model puts Diego in the split, but the text only mentions Ana.
    const invented = draftStub({});
    const { group: g2, draft: draft2 } = await setup(invented.aiAssistant);
    const ids = [g2.byName.me, g2.byName['Ana Lima'], g2.byName['Diego Rocha']];
    invented.aiAssistant.draftExpense = async (_t, _m, me) => ({
      description: 'Mercado',
      amountCents: 8600,
      quantity: 1,
      unitPriceCents: null,
      category: 'mercado',
      payerMemberIds: [me],
      participantMemberIds: ids,
      everyone: false,
      confidence: 0.9,
      note: null,
    });
    const reviewed = await draft2('paguei 86 no mercado, divide comigo e Ana');
    expect(reviewed.data.participantMemberIds).toEqual([g2.byName.me, g2.byName['Ana Lima']]);
    expect(reviewed.data.note).toBe('Tirei Diego da divisão: não foi citado no texto.');
  });

  it('explica o saldo pelas contas quando a IA falha', async () => {
    const stub = draftStub({});
    const { victor, group } = await setup(stub.aiAssistant);
    await h.call(`/groups/${group.id}/expenses`, {
      cookie: victor,
      json: { description: 'Leite', amountCents: 9000, spentOn: '2026-11-27', splitMode: 'equal', everyone: true },
    });
    const result = await h.call(`/groups/${group.id}/balance/explanation`, { cookie: victor, json: {} });
    expect(result.status).toBe(200);
    expect(result.data.source).toBe('rules');
    expect(result.data.explanation).toBe('Você tem R$ 60,00 a receber. Nas despesas, você pagou R$ 60,00 a mais do que a sua parte (por exemplo, Leite em 27/11).');
  });
});

describe('fotos e ícones', () => {
  const webp = () => {
    const bytes = new Uint8Array(64);
    bytes.set([...'RIFF'].map((c) => c.charCodeAt(0)), 0);
    bytes.set([...'WEBP'].map((c) => c.charCodeAt(0)), 8);
    return bytes;
  };
  const upload = (bytes: Uint8Array, type = 'image/webp') => {
    const form = new FormData();
    form.append('file', new Blob([bytes as Uint8Array<ArrayBuffer>], { type }), 'foto');
    return form;
  };

  it('guarda a foto e o ícone de cada pessoa e mostra no grupo e no convite', async () => {
    const victor = await h.login('5585988124410', 'Victor');
    const ana = await h.login('5585988887777', 'Ana');
    const group = (await h.call('/groups', { cookie: victor, json: { name: 'Casa' } })).data;
    const invite = (await h.call(`/groups/${group.id}`, { cookie: victor })).data.inviteToken;
    await h.call(`/invites/${invite}/join`, { cookie: ana, json: {} });

    const sent = await h.call('/me/photo', { method: 'PUT', cookie: victor, form: upload(webp()) });
    expect(sent.status).toBe(200);
    const url = sent.data.user.avatarUrl as string;
    expect(url).toMatch(/^\/api\/photos\/[a-z0-9]{32}$/);

    const image = await h.call(url.replace('/api', ''));
    expect(image.status).toBe(200);
    expect((await h.call('/me', { method: 'PATCH', cookie: ana, json: { avatarIcon: 'gato' } })).data.user.avatarIcon).toBe('gato');

    const detail = (await h.call(`/groups/${group.id}`, { cookie: ana })).data;
    const byName = Object.fromEntries(detail.members.map((m: any) => [m.name, m]));
    expect(byName.Victor.avatarUrl).toBe(url);
    expect(byName.Ana.avatarIcon).toBe('gato');
    const publicInvite = (await h.call(`/invites/${invite}`)).data;
    expect(publicInvite.members.find((m: any) => m.name === 'Victor').avatarUrl).toBe(url);

    // A new photo replaces the old one, and the old address stops working.
    const replaced = (await h.call('/me/photo', { method: 'PUT', cookie: victor, form: upload(webp()) })).data.user.avatarUrl;
    expect(replaced).not.toBe(url);
    expect((await h.call(url.replace('/api', ''))).status).toBe(404);
    expect((await h.call('/me/photo', { method: 'DELETE', cookie: victor })).data.user.avatarUrl).toBeNull();
  });

  it('recusa o que não é foto, fotos grandes e ícones fora da lista', async () => {
    const victor = await h.login('5585988124410', 'Victor');
    const fake = new TextEncoder().encode('<svg onload="alert(1)">');
    expect((await h.call('/me/photo', { method: 'PUT', cookie: victor, form: upload(fake, 'image/webp') })).data.code).toBe('photoType');
    expect((await h.call('/me/photo', { method: 'PUT', cookie: victor, form: upload(new Uint8Array(400 * 1024)) })).data.code).toBe('photoSize');
    expect((await h.call('/me', { method: 'PATCH', cookie: victor, json: { avatarIcon: 'gatourso' } })).data.code).toBe('icon');
    expect((await h.call('/me', { method: 'PATCH', cookie: victor, json: { avatarIcon: '🦊' } })).data.code).toBe('icon');
    expect((await h.call('/me', { method: 'PATCH', cookie: victor, json: { avatarIcon: 'toString' } })).data.code).toBe('icon');
    expect((await h.call('/me', { method: 'PATCH', cookie: victor, json: { avatarIcon: 'foguete' } })).data.user.avatarIcon).toBe('foguete');
    expect((await h.call('/me', { method: 'PATCH', cookie: victor, json: { avatarIcon: null } })).data.user.avatarIcon).toBeNull();
    expect((await h.call('/me/photo', { method: 'PUT', form: upload(webp()) })).status).toBe(401);
  });

  it('qualquer participante troca a foto e o ícone do grupo; quem é de fora não', async () => {
    const victor = await h.login('5585988124410', 'Victor');
    const ana = await h.login('5585988887777', 'Ana');
    const group = (await h.call('/groups', { cookie: victor, json: { name: 'Praia' } })).data;
    const invite = (await h.call(`/groups/${group.id}`, { cookie: victor })).data.inviteToken;

    expect((await h.call(`/groups/${group.id}/photo`, { method: 'PUT', cookie: ana, form: upload(webp()) })).status).toBe(404);
    await h.call(`/invites/${invite}/join`, { cookie: ana, json: {} });

    const photo = await h.call(`/groups/${group.id}/photo`, { method: 'PUT', cookie: ana, form: upload(webp()) });
    expect(photo.data.url).toMatch(/^\/api\/photos\//);
    expect((await h.call(`/groups/${group.id}`, { method: 'PATCH', cookie: ana, json: { icon: 'praia' } })).status).toBe(200);

    const home = (await h.call('/home', { cookie: victor })).data;
    expect(home.groups[0]).toMatchObject({ imageUrl: photo.data.url, icon: 'praia' });
    expect((await h.call(`/invites/${invite}`)).data).toMatchObject({ groupImageUrl: photo.data.url, groupIcon: 'praia' });

    await h.call(`/groups/${group.id}`, { method: 'DELETE', cookie: victor });
    expect((await h.call(photo.data.url.replace('/api', ''))).status).toBe(404);
  });
});

describe('lista de compras', () => {
  it('qualquer pessoa do grupo coloca itens, marca quem comprou e limpa os comprados', async () => {
    const victor = await h.login('5585988124410', 'Victor');
    const ana = await h.login('5585988887777', 'Ana');
    const group = (await h.call('/groups', { cookie: victor, json: { name: 'Casa' } })).data;
    const invite = (await h.call(`/groups/${group.id}`, { cookie: victor })).data.inviteToken;
    await h.call(`/invites/${invite}/join`, { cookie: ana, json: {} });

    const first = await h.call(`/groups/${group.id}/shopping`, { cookie: victor, json: { name: '  papel   higiênico ' } });
    expect(first.status).toBe(201);
    await h.call(`/groups/${group.id}/shopping`, { cookie: ana, json: { name: 'detergente' } });
    let list = (await h.call(`/groups/${group.id}/shopping`, { cookie: ana })).data;
    expect(list.items.map((i: any) => [i.name, i.addedByName])).toEqual([['Papel Higiênico', 'Victor'], ['Detergente', 'Você']]);
    expect((await h.call(`/groups/${group.id}`, { cookie: victor })).data.shoppingPendingCount).toBe(2);

    const paper = list.items[0].id;
    list = (await h.call(`/groups/${group.id}/shopping/${paper}`, { method: 'PATCH', cookie: ana, json: { bought: true } })).data;
    expect(list.pendingCount).toBe(1);
    expect(list.items[0].name).toBe('Detergente');
    expect(list.items[1].bought).toMatchObject({ byName: 'Você', byMe: true });
    expect((await h.call(`/groups/${group.id}/shopping`, { cookie: victor })).data.items[1].bought.byName).toBe('Ana');

    // Desmarcar volta para a lista.
    list = (await h.call(`/groups/${group.id}/shopping/${paper}`, { method: 'PATCH', cookie: victor, json: { bought: false } })).data;
    expect(list.pendingCount).toBe(2);
    await h.call(`/groups/${group.id}/shopping/${paper}`, { method: 'PATCH', cookie: victor, json: { bought: true } });
    list = (await h.call(`/groups/${group.id}/shopping/clear-bought`, { cookie: victor, json: {} })).data;
    expect(list.items.map((i: any) => i.name)).toEqual(['Detergente']);
    list = (await h.call(`/groups/${group.id}/shopping/${list.items[0].id}`, { method: 'DELETE', cookie: ana })).data;
    expect(list.items).toEqual([]);
  });

  it('não mostra nem mexe na lista de quem é de fora', async () => {
    const victor = await h.login('5585988124410', 'Victor');
    const diego = await h.login('5585999990003', 'Diego');
    const group = (await h.call('/groups', { cookie: victor, json: { name: 'Casa' } })).data;
    const item = (await h.call(`/groups/${group.id}/shopping`, { cookie: victor, json: { name: 'Café' } })).data.items[0];
    expect((await h.call(`/groups/${group.id}/shopping`, { cookie: diego })).status).toBe(404);
    expect((await h.call(`/groups/${group.id}/shopping`, { cookie: diego, json: { name: 'Pão' } })).status).toBe(404);
    expect((await h.call(`/groups/${group.id}/shopping/${item.id}`, { method: 'PATCH', cookie: diego, json: { bought: true } })).status).toBe(404);
    expect((await h.call(`/groups/${group.id}/shopping`, { cookie: victor, json: { name: '   ' } })).data.code).toBe('shoppingName');
    expect((await h.call(`/groups/${group.id}/shopping`)).status).toBe(401);
  });
});

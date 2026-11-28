import { beforeEach, describe, expect, it } from 'vitest';
import type { GroupDetail } from '@rachadinha/shared';
import { createHarness, type Harness } from './harness';

const VICTOR = '5585988124410';
/** WhatsApp often reports Brazilian mobiles without the extra 9. */
const VICTOR_WA = '558588124410';
const ANA = '5585999990001';
const BRUNO = '5585999990002';

let h: Harness;
let victor: string;

beforeEach(async () => {
  h = createHarness();
  victor = await h.login(VICTOR, 'Victor Cosmo');
});

async function createGroup(cookie: string, name: string, memberNames: string[] = []) {
  const { data } = await h.call<{ id: number }>('/groups', { json: { name, memberNames }, cookie });
  return data.id;
}

async function join(cookie: string, groupId: number, memberName?: string) {
  const detail = (await h.call<GroupDetail>(`/groups/${groupId}`, { cookie: victor })).data;
  const member = detail.members.find((m) => m.name === memberName);
  await h.call(`/invites/${detail.inviteToken}/join`, { cookie, json: member ? { memberId: member.id } : {} });
}

const lastTo = (phone: string) => h.sentTo(phone).at(-1)!;

describe('WhatsApp webhook', () => {
  it('answers the Meta verification and rejects unsigned calls', async () => {
    const ok = await h.call('/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=local-verify-token&hub.challenge=42');
    expect(ok.data).toBe(42);
    expect((await h.call('/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=errado&hub.challenge=42')).status).toBe(403);
    const unsigned = await h.call('/whatsapp/webhook', { body: '{}', headers: { 'content-type': 'application/json', 'x-hub-signature-256': 'sha256=00' } });
    expect(unsigned.status).toBe(401);
  });

  it('tells unknown numbers how to start', async () => {
    await h.sendWhatsApp('5511900000000', { text: 'leite 100 todos' });
    expect(lastTo('5511900000000')).toMatchObject({ kind: 'text' });
    expect((lastTo('5511900000000') as { body: string }).body).toContain('Ainda não achei uma conta');
  });
});

describe('launching from the private chat', () => {
  it('"leite 100 todos" with one group: saves, offers undo and tells the others', async () => {
    const groupId = await createGroup(victor, 'República Casa Amarela', ['Ana Lima', 'Bruno Almeida', 'Diego Rocha']);
    const ana = await h.login(ANA, 'Ana');
    await join(ana, groupId, 'Ana Lima');
    const bruno = await h.login(BRUNO, 'Bruno');
    await join(bruno, groupId, 'Bruno Almeida');

    await h.sendWhatsApp(VICTOR_WA, { text: 'leite 100 todos' });

    const reply = lastTo(VICTOR_WA);
    expect(reply.kind).toBe('buttons');
    if (reply.kind !== 'buttons') return;
    expect(reply.body).toContain('Lancei *Leite* de R$ 100,00 em *República Casa Amarela*, dividido entre todo o grupo. R$ 25,00 para cada.');
    expect(reply.body).toContain('Avisei Ana e Bruno.');
    expect(reply.buttons[0]).toMatchObject({ title: 'Desfazer' });

    // Diego has no account yet: nobody to notify. Ana and Bruno get the template with their share.
    const notices = h.whatsapp.sent.filter((m) => m.kind === 'template' && m.template === 'despesa_lancada');
    expect(notices.map((n) => n.to).sort()).toEqual([ANA, BRUNO]);
    expect(notices[0]).toMatchObject({
      params: ['Victor', 'Leite', 'R$ 100,00', 'República Casa Amarela', 'R$ 25,00', `http://localhost:5173/grupos/${groupId}/despesas/1`],
    });

    const detail = (await h.call<GroupDetail>(`/groups/${groupId}`, { cookie: victor })).data;
    expect(detail.myBalanceCents).toBe(7500);
    expect(detail.expenses[0]).toMatchObject({ description: 'Leite', everyone: true, source: 'whatsapp' });
  });

  it('ignores WhatsApp retries of the same message', async () => {
    const groupId = await createGroup(victor, 'Casa', ['Ana']);
    await h.sendWhatsApp(VICTOR_WA, { text: 'gás 128', id: 'wamid.same' });
    await h.sendWhatsApp(VICTOR_WA, { text: 'gás 128', id: 'wamid.same' });
    const detail = (await h.call<GroupDetail>(`/groups/${groupId}`, { cookie: victor })).data;
    expect(detail.expenses).toHaveLength(1);
  });

  it('asks which group with buttons when there is more than one', async () => {
    const casa = await createGroup(victor, 'Casa Amarela', ['Ana']);
    const bar = await createGroup(victor, 'Bar de sexta', ['Diego']);
    await h.sendWhatsApp(VICTOR_WA, { text: '@Rachadinha adicionar 100 de leite para todos' });

    const question = lastTo(VICTOR_WA);
    expect(question.kind).toBe('buttons');
    if (question.kind !== 'buttons') return;
    expect(question.body).toBe('Em qual grupo eu lanço *Leite* de R$ 100,00?');
    expect(question.buttons.map((b) => b.title).sort()).toEqual(['Bar de sexta', 'Casa Amarela']);

    const barButton = question.buttons.find((b) => b.title === 'Bar de sexta')!;
    await h.sendWhatsApp(VICTOR_WA, { replyId: barButton.id });
    expect((lastTo(VICTOR_WA) as { body: string }).body).toContain('em *Bar de sexta*');
    expect((await h.call<GroupDetail>(`/groups/${bar}`, { cookie: victor })).data.expenses).toHaveLength(1);
    expect((await h.call<GroupDetail>(`/groups/${casa}`, { cookie: victor })).data.expenses).toHaveLength(0);

    // The same choice can't be used twice.
    await h.sendWhatsApp(VICTOR_WA, { replyId: barButton.id });
    expect((lastTo(VICTOR_WA) as { body: string }).body).toContain('já foi usada');
  });

  it('uses a list when there are more than three groups', async () => {
    for (const name of ['A', 'B', 'C', 'D']) await createGroup(victor, `Grupo ${name}`);
    await h.sendWhatsApp(VICTOR_WA, { text: 'pizza 90' });
    expect(lastTo(VICTOR_WA)).toMatchObject({ kind: 'list' });
  });

  it('splits only with the people named, and refuses names it cannot find', async () => {
    const groupId = await createGroup(victor, 'Bar', ['Ana Lima', 'Diego Rocha', 'Bruno']);
    await h.sendWhatsApp(VICTOR_WA, { text: 'uber 32 eu e diego' });
    expect((lastTo(VICTOR_WA) as { body: string }).body).toContain('dividido entre você e Diego. R$ 16,00 para cada.');

    await h.sendWhatsApp(VICTOR_WA, { text: 'mercado 50 com carla' });
    const refusal = (lastTo(VICTOR_WA) as { body: string }).body;
    expect(refusal).toContain('Não achei *carla* em Bar. Pessoas do grupo: Ana, Diego e Bruno.');

    const detail = (await h.call<GroupDetail>(`/groups/${groupId}`, { cookie: victor })).data;
    expect(detail.expenses).toHaveLength(1);
    expect(detail.members.find((m) => m.name === 'Diego Rocha')?.balanceCents).toBe(-1600);
  });

  it('undoes with the button and with "desfazer"', async () => {
    const groupId = await createGroup(victor, 'Casa', ['Ana']);
    await h.sendWhatsApp(VICTOR_WA, { text: 'leite 100 todos' });
    const reply = lastTo(VICTOR_WA);
    if (reply.kind !== 'buttons') throw new Error('expected buttons');
    await h.sendWhatsApp(VICTOR_WA, { replyId: reply.buttons[0].id });
    expect((lastTo(VICTOR_WA) as { body: string }).body).toBe('Pronto, desfiz *Leite* de R$ 100,00 em Casa.');

    await h.sendWhatsApp(VICTOR_WA, { text: 'pão 12 todos' });
    await h.sendWhatsApp(VICTOR_WA, { text: 'desfazer' });
    expect((lastTo(VICTOR_WA) as { body: string }).body).toContain('desfiz *Pão*');
    expect((await h.call<GroupDetail>(`/groups/${groupId}`, { cookie: victor })).data.expenses).toHaveLength(0);
  });

  it('only the author can undo', async () => {
    const groupId = await createGroup(victor, 'Casa', ['Ana Lima']);
    const ana = await h.login(ANA, 'Ana');
    await join(ana, groupId, 'Ana Lima');
    await h.sendWhatsApp(VICTOR_WA, { text: 'leite 100 todos' });
    const reply = h.sentTo(VICTOR_WA).find((m) => m.kind === 'buttons');
    if (reply?.kind !== 'buttons') throw new Error('expected buttons');
    await h.sendWhatsApp(ANA, { replyId: reply.buttons[0].id });
    expect((lastTo(ANA) as { body: string }).body).toContain('Só quem lançou');
  });

  it('answers "saldo", help, and media it cannot read yet', async () => {
    await createGroup(victor, 'Casa', ['Ana']);
    await h.sendWhatsApp(VICTOR_WA, { text: 'leite 100 todos' });
    await h.sendWhatsApp(VICTOR_WA, { text: 'saldo' });
    const balance = (lastTo(VICTOR_WA) as { body: string }).body;
    expect(balance).toContain('*No total, te devem R$ 50,00.*');
    expect(balance).toContain('• Casa: te devem R$ 50,00');

    await h.sendWhatsApp(VICTOR_WA, { text: 'oi' });
    expect((lastTo(VICTOR_WA) as { body: string }).body).toContain('Oi, Victor!');
    await h.sendWhatsApp(VICTOR_WA, { type: 'audio' });
    expect((lastTo(VICTOR_WA) as { body: string }).body).toContain('só mensagens de texto');
  });
});

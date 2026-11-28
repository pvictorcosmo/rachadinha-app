import { describe, expect, it } from 'vitest';
import {
  buildPixCopyPaste,
  computeBalances,
  computeShares,
  crc16,
  directDebts,
  formatBRL,
  normalizePhone,
  parseAmountToCents,
  parseBotMessage,
  phoneVariants,
  simplifyDebts,
  validateSplit,
} from '../src';

describe('money', () => {
  it('reads amounts the way people type them', () => {
    expect(parseAmountToCents('100')).toBe(10000);
    expect(parseAmountToCents('100,5')).toBe(10050);
    expect(parseAmountToCents('1.234,56')).toBe(123456);
    expect(parseAmountToCents('1.234')).toBe(123400);
    expect(parseAmountToCents('74.50')).toBe(7450);
    expect(parseAmountToCents('R$ 32')).toBe(3200);
    expect(parseAmountToCents('0')).toBeNull();
    expect(parseAmountToCents('abc')).toBeNull();
    expect(parseAmountToCents('1,2,3')).toBeNull();
  });

  it('formats with sign', () => {
    expect(formatBRL(31240, { signed: true })).toBe('+R$ 312,40');
    expect(formatBRL(-7450, { signed: true })).toBe('−R$ 74,50');
    expect(formatBRL(123456)).toBe('R$ 1.234,56');
  });
});

describe('split', () => {
  it('splits equally and gives leftover cents to the payer', () => {
    const shares = computeShares(10000, 'equal', [1, 2, 3].map((memberId) => ({ memberId, value: 1 })), [2]);
    expect(shares).toEqual([
      { memberId: 1, cents: 3333 },
      { memberId: 2, cents: 3334 },
      { memberId: 3, cents: 3333 },
    ]);
  });

  it('splits by shares (2:1:1:1)', () => {
    const shares = computeShares(320000, 'shares', [
      { memberId: 1, value: 2 },
      { memberId: 2, value: 1 },
      { memberId: 3, value: 1 },
      { memberId: 4, value: 1 },
    ]);
    expect(shares.map((s) => s.cents)).toEqual([128000, 64000, 64000, 64000]);
  });

  it('always adds up to the total', () => {
    for (const total of [1, 7, 100, 9999, 123457]) {
      const shares = computeShares(total, 'percent', [
        { memberId: 1, value: 3333 },
        { memberId: 2, value: 3333 },
        { memberId: 3, value: 3334 },
      ]);
      expect(shares.reduce((s, x) => s + x.cents, 0)).toBe(total);
    }
  });

  it('rejects splits that do not close', () => {
    expect(validateSplit(1000, 'exact', [{ memberId: 1, value: 900 }])).toEqual({ code: 'exactMismatch', differenceCents: 100 });
    expect(validateSplit(1000, 'percent', [{ memberId: 1, value: 5000 }])).toEqual({ code: 'percentMismatch', differenceBasisPoints: 5000 });
    expect(validateSplit(1000, 'equal', [])).toEqual({ code: 'noParticipants' });
  });
});

describe('balances', () => {
  // The trip from the design: 9 direct transfers become 3.
  const expenses = [
    { payers: [{ memberId: 1, cents: 30000 }], shares: [1, 2, 3].map((memberId) => ({ memberId, cents: 10000 })) },
    { payers: [{ memberId: 2, cents: 6000 }], shares: [1, 2, 3].map((memberId) => ({ memberId, cents: 2000 })) },
  ];

  it('sums to zero and simplifies', () => {
    const balances = computeBalances([1, 2, 3], expenses, []);
    expect([...balances.values()].reduce((s, c) => s + c, 0)).toBe(0);
    expect(balances.get(1)).toBe(18000);
    const transfers = simplifyDebts(balances);
    expect(transfers.reduce((s, t) => s + t.cents, 0)).toBe(18000);
    expect(transfers.every((t) => t.toMemberId === 1)).toBe(true);
  });

  it('settlements reduce what is owed', () => {
    const balances = computeBalances([1, 2, 3], expenses, [{ fromMemberId: 3, toMemberId: 1, cents: 12000 }]);
    expect(balances.get(3)).toBe(0);
    expect(simplifyDebts(balances)).toEqual([{ fromMemberId: 2, toMemberId: 1, cents: 6000 }]);
  });

  it('direct debts net out pairs', () => {
    const debts = directDebts(expenses, []);
    const twoToOne = debts.find((d) => d.fromMemberId === 2 && d.toMemberId === 1);
    expect(twoToOne?.cents).toBe(8000); // owes 100 to 1, is owed 20 by 1
  });
});

describe('phone', () => {
  it('normalizes Brazilian numbers', () => {
    expect(normalizePhone('(85) 9 8812-4410')).toBe('5585988124410');
    expect(normalizePhone('+55 85 98812-4410')).toBe('5585988124410');
    expect(normalizePhone('123')).toBeNull();
  });

  it('knows the old form without the extra 9', () => {
    expect(phoneVariants('5585988124410')).toEqual(['5585988124410', '558588124410']);
    expect(phoneVariants('558588124410')).toEqual(['558588124410', '5585988124410']);
  });
});

describe('bot messages', () => {
  it('understands the short form', () => {
    expect(parseBotMessage('leite 100 todos')).toEqual({ kind: 'expense', description: 'Leite', amountCents: 10000, people: { scope: 'everyone' } });
  });

  it('understands the long form with a mention', () => {
    expect(parseBotMessage('@Rachadinha adicionar 100 de leite para todos')).toEqual({
      kind: 'expense',
      description: 'Leite',
      amountCents: 10000,
      people: { scope: 'everyone' },
    });
  });

  it('reads named people', () => {
    expect(parseBotMessage('mercado 240,50 com Ana e Bruno')).toEqual({
      kind: 'expense',
      description: 'Mercado',
      amountCents: 24050,
      people: { scope: 'named', names: ['ana', 'bruno'] },
    });
    expect(parseBotMessage('uber 32 eu e diego')).toMatchObject({ description: 'Uber', amountCents: 3200, people: { scope: 'named', names: ['diego'] } });
  });

  it('defaults to everyone and uses the last number as the amount', () => {
    expect(parseBotMessage('2 pizzas 90')).toMatchObject({ description: '2 pizzas', amountCents: 9000, people: { scope: 'everyone' } });
    expect(parseBotMessage('Paguei o gás 128 reais')).toMatchObject({ description: 'Gás', amountCents: 12800 });
  });

  it('knows the other commands', () => {
    expect(parseBotMessage('saldo')).toEqual({ kind: 'balance' });
    expect(parseBotMessage('Desfazer')).toEqual({ kind: 'undo' });
    expect(parseBotMessage('oi')).toEqual({ kind: 'help' });
    expect(parseBotMessage('tudo bem?')).toEqual({ kind: 'unknown' });
  });
});

describe('pix', () => {
  it('matches the CRC of the example in the Banco Central manual', () => {
    const example = '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304';
    expect(crc16(example)).toBe('1D3D');
  });

  it('builds a copy-and-paste code with the amount', () => {
    const code = buildPixCopyPaste({ key: 'Bruno.Almeida@email.com', receiverName: 'Bruno Almeida', city: 'Fortaleza', amountCents: 7450, reference: 'P-0121' });
    expect(code).toContain('0123bruno.almeida@email.com');
    expect(code).toContain('540574.50');
    expect(code).toContain('5913BRUNO ALMEIDA');
    expect(code).toContain('0505P0121');
    expect(crc16(code.slice(0, -4))).toBe(code.slice(-4));
  });
});

describe('item names', () => {
  it('writes every item the same way', async () => {
    const { formatItemName } = await import('../src');
    expect(formatItemName('peito de frango')).toBe('Peito de Frango');
    expect(formatItemName('  PEITO   DE FRANGO ')).toBe('Peito de Frango');
    expect(formatItemName('conta de luz e água')).toBe('Conta de Luz e Água');
    expect(formatItemName('café da manhã')).toBe('Café da Manhã');
    expect(formatItemName('de volta pra casa')).toBe('De Volta pra Casa');
    expect(formatItemName('coca cola 2l')).toBe('Coca Cola 2l');
    expect(formatItemName('pão-de-queijo')).toBe('Pão-de-Queijo');
    expect(formatItemName('pedido no iFood')).toBe('Pedido no iFood');
    expect(formatItemName('TV da sala')).toBe('TV da Sala');
    expect(formatItemName('Conta de luz · Enel')).toBe('Conta de Luz · Enel');
  });
});

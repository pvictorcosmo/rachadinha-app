import { describe, expect, it } from 'vitest';
import { CloudflareAiAssistantGateway } from '../src/infrastructure/ai/cloudflare-ai-assistant.gateway';

type ModelRequest = { messages: { role: string; content: string }[] };

function fakeAi(response: unknown, onRequest?: (request: ModelRequest) => void) {
  return {
    run: async (_model: string, request: ModelRequest) => {
      onRequest?.(request);
      return { response };
    },
  } as unknown as Ai;
}

describe('CloudflareAiAssistantGateway', () => {
  it('inclui a pessoa atual ao interpretar "divide comigo" e corrige categorias explícitas', async () => {
    let request: ModelRequest | undefined;
    const gateway = new CloudflareAiAssistantGateway(
      fakeAi(
        JSON.stringify({
          description: 'Mercado',
          amountCents: 8600,
          quantity: 1,
          unitPriceCents: null,
          category: 'comida fora',
          payerMemberIds: [11],
          participantMemberIds: [12],
          everyone: false,
          confidence: 0.9,
          note: null,
        }),
        (value) => {
          request = value;
        },
      ),
    );

    const draft = await gateway.draftExpense(
      'paguei 86 no mercado, divide comigo e Ana',
      [{ id: 11, name: 'Paulo' }, { id: 12, name: 'Ana Lima' }],
      11,
    );

    expect(draft).toMatchObject({
      amountCents: 8600,
      category: 'mercado',
      payerMemberIds: [11],
      participantMemberIds: [12, 11],
      everyone: false,
    });
    expect(request?.messages[0].content).toContain('"Divide comigo e Ana" inclui o usuário atual e Ana');
  });

  it('distinguishes total price from per-unit price and normalizes product descriptions', async () => {
    const members = [{ id: 11, name: 'Paulo' }];
    const totalPriceGateway = new CloudflareAiAssistantGateway(
      fakeAi(JSON.stringify({
        description: '6 unidades creme de leite',
        amountCents: 20000,
        quantity: 6,
        unitPriceCents: null,
        category: 'mercado',
        payerMemberIds: [11],
        participantMemberIds: null,
        everyone: true,
        confidence: 0.9,
        note: null,
      })),
    );
    const totalPriceDraft = await totalPriceGateway.draftExpense('200 reais creme de leite 6 unidades', members, 11);
    expect(totalPriceDraft).toMatchObject({
      description: 'Creme de Leite',
      amountCents: 20000,
      quantity: 6,
      unitPriceCents: null,
    });

    const unitPriceGateway = new CloudflareAiAssistantGateway(
      fakeAi(JSON.stringify({
        description: '1 creme de leite',
        amountCents: 390,
        quantity: 1,
        unitPriceCents: 390,
        category: 'mercado',
        payerMemberIds: [11],
        participantMemberIds: null,
        everyone: true,
        confidence: 0.9,
        note: null,
      })),
    );
    const unitPriceDraft = await unitPriceGateway.draftExpense(
      'adicione 1 creme de leite, paguei 3,90',
      members,
      11,
    );
    expect(unitPriceDraft).toMatchObject({
      description: 'Creme de Leite',
      amountCents: 390,
      quantity: 1,
      unitPriceCents: null,
    });

    const multipleUnitsGateway = new CloudflareAiAssistantGateway(
      fakeAi({
        description: 'creme de leite',
        amountCents: 390,
        quantity: 1,
        unitPriceCents: 390,
        category: 'mercado',
        payerMemberIds: [11],
        participantMemberIds: null,
        everyone: true,
        confidence: 0.9,
        note: null,
      }),
    );
    const multipleUnitsDraft = await multipleUnitsGateway.draftExpense(
      'paguei 3,90 creme de leite em cada unidade, peguei 6',
      members,
      11,
    );
    expect(multipleUnitsDraft).toMatchObject({
      description: 'Creme de Leite',
      amountCents: 2340,
      quantity: 6,
      unitPriceCents: 390,
    });
  });

  it('rejects balance explanations without the exact balance or with placeholders', async () => {
    const gateway = new CloudflareAiAssistantGateway(fakeAi('Seu saldo é [inserir valor].'));
    await expect(
      gateway.explainBalance({
        balanceCents: 4300,
        expenseEffectCents: 4300,
        paymentsMadeCents: 0,
        paymentsReceivedCents: 0,
        expenses: [{ description: 'Mercado', spentOn: '2026-11-28', amountCents: 8600, effectCents: 4300 }],
      }),
    ).rejects.toMatchObject({ code: 'aiResponseInvalid' });
  });

  it('provides formatted balance facts and accepts a concrete explanation', async () => {
    let request: ModelRequest | undefined;
    const gateway = new CloudflareAiAssistantGateway(
      fakeAi('Seu saldo é R$ 43,00 a receber porque você pagou R$ 43,00 além da sua parte no Mercado.', (value) => {
        request = value;
      }),
    );

    const explanation = await gateway.explainBalance({
      balanceCents: 4300,
      expenseEffectCents: 4300,
      paymentsMadeCents: 0,
      paymentsReceivedCents: 0,
      expenses: [{ description: 'Mercado', spentOn: '2026-11-28', amountCents: 8600, effectCents: 4300 }],
    });

    expect(explanation).toContain('R$ 43,00');
    expect(request?.messages[0].content).toContain('balanceFormatted');
    expect(request?.messages[1].content).toContain('"balanceFormatted":"R$ 43,00 a receber"');
  });
});

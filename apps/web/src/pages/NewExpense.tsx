import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CATEGORIES, computeShares, formatBRL, formatItemName, parseAmountToCents, validateSplit, type ExpenseDetail, type GroupDetail, type SplitMode } from '@rachadinha/shared';
import { api } from '../lib/api';
import { Avatar, ErrorState, Icon, Loading, TopBar, useData } from '../ui/kit';

const MODES: { mode: SplitMode; label: string; word: string }[] = [
  { mode: 'equal', label: 'Igual', word: 'igualmente' },
  { mode: 'exact', label: 'Valores', word: 'por valores' },
  { mode: 'percent', label: '%', word: 'por porcentagem' },
  { mode: 'shares', label: 'Cotas', word: 'por cotas' },
];

/** The "+" of the tab bar: with one group go straight to it, otherwise ask which. */
export function PickGroupForExpense() {
  const { data, error, loading, reload } = useData(() => api.home());
  if (loading && !data) return <main className="screen"><TopBar title="Nova despesa" back="/" /><Loading /></main>;
  if (error || !data) return <main className="screen"><TopBar title="Nova despesa" back="/" /><ErrorState message={error ?? ''} retry={reload} /></main>;
  if (data.groups.length === 1) return <Navigate to={`/grupos/${data.groups[0].id}/nova-despesa`} replace />;
  return (
    <main className="screen">
      <TopBar title="Em qual grupo?" back="/" />
      <div className="content">
        {data.groups.length ? (
          <div className="card flush">
            {data.groups.map((g) => (
              <Link key={g.id} to={`/grupos/${g.id}/nova-despesa`} className="row">
                <Avatar name={g.name} square photo={g.imageUrl} icon={g.icon} />
                <span className="grow">
                  <span className="title">{g.name}</span>
                  <span className="sub">{g.memberCount} pessoas</span>
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="card empty">
            Crie um grupo primeiro.
            <Link to="/novo-grupo" className="btn" style={{ marginTop: 16 }}>
              Criar grupo
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}

export function NewExpense() {
  const groupId = Number(useParams().groupId);
  const { data: group, error, loading, reload } = useData(() => api.group(groupId), [groupId]);
  if (loading && !group) return <main className="screen"><TopBar title="Nova despesa" back={`/grupos/${groupId}`} /><Loading /></main>;
  if (error || !group) return <main className="screen"><TopBar title="Nova despesa" back={`/grupos/${groupId}`} /><ErrorState message={error ?? ''} retry={reload} /></main>;
  return <ExpenseForm group={group} />;
}

export function EditExpense() {
  const { groupId: rawGroupId, expenseId: rawExpenseId } = useParams();
  const groupId = Number(rawGroupId);
  const expenseId = Number(rawExpenseId);
  const groupState = useData(() => api.group(groupId), [groupId]);
  const expenseState = useData(() => api.expense(groupId, expenseId), [groupId, expenseId]);
  const back = `/grupos/${groupId}/despesas/${expenseId}`;
  if ((groupState.loading && !groupState.data) || (expenseState.loading && !expenseState.data)) {
    return <main className="screen"><TopBar title="Editar despesa" back={back} /><Loading /></main>;
  }
  const error = groupState.error ?? expenseState.error;
  if (error || !groupState.data || !expenseState.data) {
    return <main className="screen"><TopBar title="Editar despesa" back={back} /><ErrorState message={error ?? ''} retry={() => { groupState.reload(); expenseState.reload(); }} /></main>;
  }
  return <ExpenseForm group={groupState.data} existing={expenseState.data} />;
}

function amountInput(cents: number) {
  return (cents / 100).toFixed(2).replace('.', ',');
}

const MAX_QUANTITY = 100_000;

function ExpenseForm({ group, existing }: { group: GroupDetail; existing?: ExpenseDetail }) {
  const navigate = useNavigate();
  // From the lista de compras: "Lançar o que comprei" opens this form already named.
  const [params] = useSearchParams();
  const [priceMode, setPriceMode] = useState<'total' | 'unit'>(() => existing?.unitPriceCents ? 'unit' : 'total');
  const [amountText, setAmountText] = useState(() => existing ? amountInput(existing.unitPriceCents ?? existing.amountCents) : '');
  const [quantityText, setQuantityText] = useState(() => String(existing?.quantity ?? 1));
  const [description, setDescription] = useState(existing?.description ?? formatItemName(params.get('descricao') ?? '').slice(0, 80));
  const [category, setCategory] = useState<string>(existing?.category ?? ((CATEGORIES as readonly string[]).includes(params.get('categoria') ?? '') ? params.get('categoria')! : 'geral'));
  const [spentOn, setSpentOn] = useState(existing?.spentOn ?? new Date().toLocaleDateString('sv-SE'));
  const [payerId, setPayerId] = useState<number | 'many'>(() => existing?.payers.length === 1 ? existing.payers[0].memberId : existing ? 'many' : group.meMemberId);
  const [payerAmounts, setPayerAmounts] = useState<Record<number, string>>(() => Object.fromEntries((existing?.payers ?? []).map((p) => [p.memberId, amountInput(p.cents)])));
  const [everyone, setEveryone] = useState(existing?.everyone ?? true);
  const [mode, setMode] = useState<SplitMode>(existing?.splitMode ?? 'equal');
  const [included, setIncluded] = useState<Set<number>>(() => new Set(existing ? existing.shares.map((s) => s.memberId) : group.members.map((m) => m.id)));
  const [values, setValues] = useState<Record<number, string>>(() => Object.fromEntries((existing?.shares ?? []).map((s) => [
    s.memberId,
    existing?.splitMode === 'exact' ? amountInput(s.cents) : existing?.splitMode === 'percent' ? String(s.value / 100) : String(s.value),
  ])));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [aiText, setAiText] = useState('');
  const [aiNote, setAiNote] = useState('');
  const [aiConfidence, setAiConfidence] = useState<number | null>(null);
  const [aiBusy, setAiBusy] = useState(false);

  const enteredCents = parseAmountToCents(amountText) ?? 0;
  const quantity = Number(quantityText);
  /** − and + buttons; typing in the middle also works. With one unit, "total" and "each" are the same. */
  const stepQuantity = (delta: number) => {
    const current = Number.isSafeInteger(quantity) && quantity >= 1 ? quantity : 1;
    const next = Math.min(MAX_QUANTITY, Math.max(1, current + delta));
    setQuantityText(String(next));
    if (next === 1) setPriceMode('total');
  };
  const quantityValid = Number.isSafeInteger(quantity) && quantity >= 1 && quantity <= 100_000;
  const calculatedAmount = priceMode === 'unit' ? enteredCents * quantity : enteredCents;
  const amountCents = quantityValid && Number.isSafeInteger(calculatedAmount) && calculatedAmount <= 100_000_000 ? calculatedAmount : 0;

  // "Todo o grupo" only splits equally; choosing another mode turns it off.
  useEffect(() => {
    if (mode !== 'equal') setEveryone(false);
  }, [mode]);

  const entries = useMemo(() => {
    const ids = everyone ? group.members.map((m) => m.id) : [...included];
    return ids.map((memberId) => {
      const raw = values[memberId] ?? '';
      let value = 1;
      if (mode === 'exact') value = parseAmountToCents(raw) ?? 0;
      if (mode === 'percent') value = Math.round(Number(raw.replace(',', '.') || 0) * 100);
      if (mode === 'shares') value = Math.max(0, Math.round(Number(raw || 1)));
      return { memberId, value };
    });
  }, [everyone, included, values, mode, group.members]);

  const payers =
    payerId === 'many'
      ? Object.entries(payerAmounts)
          .map(([id, text]) => ({ memberId: Number(id), cents: parseAmountToCents(text) ?? 0 }))
          .filter((p) => p.cents > 0)
      : [{ memberId: payerId, cents: amountCents }];
  const payersTotal = payers.reduce((s, p) => s + p.cents, 0);

  const problem = amountCents ? validateSplit(amountCents, everyone ? 'equal' : mode, entries) : null;
  const shares = amountCents && !problem ? computeShares(amountCents, everyone ? 'equal' : mode, entries, payers.map((p) => p.memberId)) : [];
  const shareOf = (id: number) => shares.find((s) => s.memberId === id)?.cents;

  let status = '';
  if (!quantityValid) status = 'A quantidade precisa ser de 1 a 100.000';
  else if (calculatedAmount > 100_000_000) status = 'O valor total passou do limite permitido';
  else if (!amountCents) status = priceMode === 'unit' ? 'Digite o preço por unidade' : 'Digite o valor total';
  else if (payerId === 'many' && payersTotal !== amountCents) status = `Quem pagou soma ${formatBRL(payersTotal)} de ${formatBRL(amountCents)}`;
  else if (problem?.code === 'noParticipants') status = 'Escolha quem divide';
  else if (problem?.code === 'exactMismatch') status = `Faltam ${formatBRL(problem.differenceCents)} para fechar`;
  else if (problem?.code === 'percentMismatch') status = `As porcentagens somam ${(10000 - problem.differenceBasisPoints) / 100}%`;
  else if (problem) status = 'Algum valor está errado';
  const ready = !!amountCents && !problem && description.trim() && (payerId !== 'many' || payersTotal === amountCents);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError('');
    try {
      const request = {
        description: formatItemName(description),
        amountCents,
        quantity,
        unitPriceCents: priceMode === 'unit' ? enteredCents : null,
        spentOn,
        category,
        payers,
        splitMode: everyone ? 'equal' : mode,
        everyone,
        participants: everyone ? [] : entries,
      };
      if (existing) {
        await api.updateExpense(group.id, existing.id, request);
        navigate(`/grupos/${group.id}/despesas/${existing.id}`, { replace: true });
      } else {
        const { id } = await api.createExpense(group.id, request);
        navigate(`/grupos/${group.id}/despesas/${id}`, { replace: true });
      }
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  async function interpretExpense() {
    setAiBusy(true);
    setAiNote('');
    setAiConfidence(null);
    setError('');
    try {
      const draft = await api.draftExpense(group.id, aiText);
      if (draft.description) setDescription(draft.description);
      if (draft.unitPriceCents !== null) {
        setQuantityText(String(draft.quantity));
        setPriceMode('unit');
        setAmountText(amountInput(draft.unitPriceCents));
      } else {
        setQuantityText(String(Math.max(1, draft.quantity)));
        setPriceMode('total');
        if (draft.amountCents !== null) setAmountText(amountInput(draft.amountCents));
      }
      setCategory(draft.category);
      if (draft.payerMemberIds.length === 1) {
        setPayerId(draft.payerMemberIds[0]);
      } else if (draft.payerMemberIds.length > 1) {
        setPayerId('many');
        setPayerAmounts(Object.fromEntries(group.members.map((member) => [member.id, ''])));
        setAiNote(draft.note ?? 'A IA identificou mais de uma pessoa que pagou. Confira e informe quanto cada uma pagou.');
      } else {
        setPayerId('many');
        setPayerAmounts(Object.fromEntries(group.members.map((member) => [member.id, ''])));
        setAiNote(draft.note ?? 'Não consegui identificar quem pagou. Informe os valores de cada pessoa.');
      }
      if (draft.everyone) {
        setEveryone(true);
        setMode('equal');
        setIncluded(new Set(group.members.map((member) => member.id)));
      } else if (draft.participantMemberIds !== null) {
        setEveryone(false);
        setMode('equal');
        setIncluded(new Set(draft.participantMemberIds));
      } else if (draft.note) {
        setEveryone(false);
        setMode('equal');
        setIncluded(new Set());
      }
      if (draft.note) setAiNote(draft.note);
      else if (draft.source === 'rules') setAiNote('Entendi na hora, sem precisar da IA. Confira os campos antes de salvar.');
      setAiConfidence(draft.confidence);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setAiBusy(false);
    }
  }

  const word = MODES.find((m) => m.mode === mode)!.word;
  const payerLabel = payerId === 'many'
    ? 'várias pessoas'
    : group.members.find((member) => member.id === payerId)?.isMe
      ? 'você'
      : group.members.find((member) => member.id === payerId)?.name ?? '';
  return (
    <main className="screen">
      <TopBar title={existing ? 'Editar despesa' : 'Nova despesa'} back={existing ? `/grupos/${group.id}/despesas/${existing.id}` : `/grupos/${group.id}`} />
      {!existing && (
        <div style={{ padding: '12px 20px 0', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <Link className="btn outline" to={`/grupos/${group.id}/recibos/importar`}>
            <Icon name="camera" size={18} /> Ler foto de recibo com IA
          </Link>
          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <label className="field">
              Descreva a despesa do seu jeito
              <textarea
                className="input"
                value={aiText}
                onChange={(event) => setAiText(event.target.value)}
                placeholder="Ex.: R$ 200 de creme de leite, 6 un.; ou R$ 3,90 cada, peguei 6"
                maxLength={500}
                rows={2}
                style={{ height: 'auto', minHeight: 76, padding: '12px 14px', resize: 'vertical' }}
              />
            </label>
            <button type="button" className="btn outline ai-button" aria-busy={aiBusy} disabled={!aiText.trim() || aiBusy} onClick={() => void interpretExpense()}>
              <Icon name="sparkles" size={19} />
              {aiBusy ? 'Pensando na despesa…' : 'Preencher rascunho com IA'}
            </button>
            {aiBusy && (
              <div className="ai-thinking" role="status" aria-live="polite">
                <span className="ai-thinking-mark"><Icon name="sparkles" size={23} /></span>
                <span>
                  <b>Organizando sua despesa</b>
                  <span className="sub">Conferindo item, quantidade, valor e divisão…</span>
                </span>
              </div>
            )}
            {aiNote && <span className="muted" role="status" style={{ fontSize: 13 }}>{aiNote}</span>}
            {aiConfidence !== null && aiConfidence < 0.65 && <span className="error-text" role="status">Confira os campos com atenção: a interpretação pode estar imprecisa.</span>}
            <span className="muted" style={{ fontSize: 12 }}>A IA só preenche o formulário. Revise tudo antes de salvar.</span>
          </section>
        </div>
      )}
      <form className="content" onSubmit={submit} id="expense-form">
        <label style={{ textAlign: 'center', display: 'block' }}>
          <span style={{ fontSize: 13, color: 'var(--mudo)' }}>{priceMode === 'unit' ? 'Quanto custa cada unidade?' : 'Quanto foi?'}</span>
          <input className="amount-input" inputMode="decimal" placeholder="R$ 0,00" value={amountText} onChange={(e) => setAmountText(e.target.value.replace(/[^\d.,]/g, ''))} autoFocus />
        </label>

        <section className="card qty-card" aria-label="Quantidade">
          <div className="qty-head">
            <span className="grow">
              <b style={{ display: 'block', fontSize: 15 }}>Quantidade</b>
              <span className="sub">{quantity > 1 ? `${quantity} unidades` : 'Comprou mais de um? Toque no +'}</span>
            </span>
            <div className="stepper">
              <button type="button" aria-label="Diminuir quantidade" disabled={!quantityValid || quantity <= 1} onClick={() => stepQuantity(-1)}>
                <Icon name="minus" size={20} strokeWidth={2.2} />
              </button>
              <label>
                <span className="sr-only">Quantidade</span>
                <input
                  inputMode="numeric"
                  value={quantityText}
                  onChange={(event) => setQuantityText(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  onFocus={(event) => event.target.select()}
                  onBlur={() => {
                    const fixed = Math.min(MAX_QUANTITY, Math.max(1, Number(quantityText) || 1));
                    setQuantityText(String(fixed));
                    if (fixed === 1) setPriceMode('total');
                  }}
                />
              </label>
              <button type="button" className="add" aria-label="Aumentar quantidade" disabled={quantityValid && quantity >= MAX_QUANTITY} onClick={() => stepQuantity(1)}>
                <Icon name="plus" size={20} strokeWidth={2.2} />
              </button>
            </div>
          </div>

          {quantity > 1 && (
            <>
              <div className="segmented" role="group" aria-label="O valor digitado é">
                <button type="button" aria-pressed={priceMode === 'total'} onClick={() => setPriceMode('total')}>
                  Valor de tudo
                </button>
                <button type="button" aria-pressed={priceMode === 'unit'} onClick={() => setPriceMode('unit')}>
                  Valor de cada
                </button>
              </div>
              {quantityValid && amountCents > 0 && (
                <p className="qty-summary" aria-live="polite">
                  {priceMode === 'unit' ? formatBRL(enteredCents) : `${amountCents % quantity ? '≈ ' : ''}${formatBRL(Math.round(amountCents / quantity))}`} × {quantity} = <b>{formatBRL(amountCents)}</b>
                </p>
              )}
            </>
          )}
        </section>

        <div className="card flush">
          <label className="row" style={{ cursor: 'text' }}>
            <span className="avatar square" style={{ background: 'var(--limao)', color: 'var(--mata)' }}>
              <Icon name="plus" />
            </span>
            <span className="grow">
              <span className="sub" style={{ display: 'block' }}>
                Descrição
              </span>
              <input value={description} onChange={(e) => setDescription(e.target.value)} onBlur={() => setDescription(formatItemName(description))} autoCapitalize="words" placeholder="Mercado, luz, pizza…" maxLength={80} style={{ width: '100%', border: 0, padding: 0, fontWeight: 600, fontSize: 16, background: 'transparent', outline: 'none' }} />
            </span>
          </label>
          <div className="row" style={{ flexWrap: 'wrap', gap: 8, fontSize: 15 }}>
            <label className="payer-field">
              Pago por
              <span className="payer-select-wrap">
                <span className="payer-select-size" aria-hidden="true">{payerLabel}</span>
                <select
                  className="payer-select"
                  value={payerId}
                  onChange={(e) => setPayerId(e.target.value === 'many' ? 'many' : Number(e.target.value))}
                >
                  {group.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.isMe ? 'você' : m.name}
                    </option>
                  ))}
                  <option value="many">várias pessoas</option>
                </select>
                <span className="payer-select-chevron" aria-hidden="true" />
              </span>
            </label>
            <span>
              e dividido <b>{everyone ? 'entre todo o grupo' : word}</b>
            </span>
          </div>
        </div>

        {payerId === 'many' && (
          <div className="card flush" aria-label="Quanto cada um pagou">
            {group.members.map((m) => (
              <label key={m.id} className="row">
                <Avatar name={m.name} size="sm" me={m.isMe} of={m} />
                <span className="grow title" style={{ fontSize: 15 }}>
                  {m.isMe ? 'Você' : m.name} pagou
                </span>
                <input className="input" inputMode="decimal" placeholder="0,00" style={{ width: 110, height: 40, textAlign: 'right' }} value={payerAmounts[m.id] ?? ''} onChange={(e) => setPayerAmounts((p) => ({ ...p, [m.id]: e.target.value }))} />
              </label>
            ))}
          </div>
        )}

        <div className="segmented" role="group" aria-label="Como dividir">
          {MODES.map((m) => (
            <button key={m.mode} type="button" aria-pressed={mode === m.mode} onClick={() => setMode(m.mode)}>
              {m.label}
            </button>
          ))}
        </div>

        <div className="card flush">
          <button
            type="button"
            role="switch"
            aria-checked={everyone}
            className="row"
            onClick={() => {
              setEveryone((on) => !on);
              setMode('equal');
            }}
          >
            <span className="grow">
              <span className="title" style={{ fontSize: 15, fontWeight: 700 }}>
                Todo o grupo
              </span>
              <span className="sub">{everyone ? 'Quem entrar depois também divide. A conta se refaz sozinha.' : 'Só as pessoas marcadas abaixo.'}</span>
            </span>
            <span className="switch" />
          </button>
          {group.members.map((m) => {
            const on = everyone || included.has(m.id);
            return (
              <div key={m.id} className="row" style={{ opacity: on ? 1 : 0.5, padding: '8px 16px' }}>
                <input
                  type="checkbox"
                  checked={on}
                  aria-label={`Incluir ${m.isMe ? 'você' : m.name}`}
                  onChange={() => {
                    setEveryone(false);
                    setIncluded((set) => {
                      const next = new Set(everyone ? group.members.map((x) => x.id) : set);
                      if (next.has(m.id)) next.delete(m.id);
                      else next.add(m.id);
                      return next;
                    });
                  }}
                  style={{ width: 24, height: 24, accentColor: 'var(--primaria)' }}
                />
                <Avatar name={m.name} size="sm" me={m.isMe} of={m} />
                <span className="grow title" style={{ fontSize: 15 }}>
                  {m.isMe ? 'Você' : m.name}
                </span>
                {on && mode !== 'equal' && (
                  <input
                    className="input"
                    inputMode="decimal"
                    aria-label={`${mode === 'exact' ? 'Valor' : mode === 'percent' ? 'Porcentagem' : 'Cotas'} de ${m.name}`}
                    placeholder={mode === 'exact' ? '0,00' : mode === 'percent' ? '%' : '1'}
                    value={values[m.id] ?? ''}
                    onChange={(e) => setValues((v) => ({ ...v, [m.id]: e.target.value }))}
                    style={{ width: 80, height: 40, textAlign: 'right', padding: '0 10px' }}
                  />
                )}
                <b className="amount" style={{ minWidth: 76, textAlign: 'right', fontSize: 15 }}>
                  {on && shareOf(m.id) !== undefined ? formatBRL(shareOf(m.id)!) : '—'}
                </b>
              </div>
            );
          })}
        </div>

        <div className="chips" role="group" aria-label="Categoria">
          {CATEGORIES.map((c) => (
            <button key={c} type="button" className="chip" aria-pressed={category === c} onClick={() => setCategory(c)}>
              {c[0].toUpperCase() + c.slice(1)}
            </button>
          ))}
        </div>
        <label className="field">
          Data
          <input className="input" type="date" value={spentOn} onChange={(e) => setSpentOn(e.target.value)} />
        </label>
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
      </form>
      <div className="bottom-bar">
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
          <span className={status ? 'muted' : 'pos'} style={{ fontWeight: 600 }}>
            {status || `A conta fecha: ${formatBRL(amountCents)}`}
          </span>
          <span className="muted">{group.name}</span>
        </div>
        <button className="btn" form="expense-form" disabled={!ready || busy}>
          {busy ? 'Salvando…' : existing ? 'Salvar alterações' : 'Salvar despesa'}
        </button>
      </div>
    </main>
  );
}

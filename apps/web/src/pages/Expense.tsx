import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { formatBRL } from '@rachadinha/shared';
import { api } from '../lib/api';
import { Avatar, ErrorState, Icon, Loading, relativeTime, TopBar, useData, useToast } from '../ui/kit';

const MODE_TEXT = { equal: 'Dividido igualmente', exact: 'Dividido por valores', percent: 'Dividido por porcentagem', shares: 'Dividido por cotas' } as const;

export function ExpensePage() {
  const params = useParams();
  const groupId = Number(params.groupId);
  const expenseId = Number(params.expenseId);
  const navigate = useNavigate();
  const toast = useToast();
  const { data: e, error, loading, reload } = useData(() => api.expense(groupId, expenseId), [groupId, expenseId]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const back = `/grupos/${groupId}`;
  if (loading && !e) return <main className="screen"><TopBar back={back} /><Loading /></main>;
  if (error || !e) return <main className="screen"><TopBar back={back} /><ErrorState message={error ?? ''} retry={reload} /></main>;

  async function remove() {
    if (!confirm(`Apagar "${e!.description}"? Os saldos voltam a ser como antes.`)) return;
    try {
      await api.deleteExpense(groupId, expenseId);
      toast('Despesa apagada');
      navigate(back, { replace: true });
    } catch (err) {
      toast((err as Error).message);
    }
  }

  async function removeReceipt() {
    if (!e?.receiptId || !confirm('Apagar a foto deste recibo? Ela será removida de todas as despesas vinculadas.')) return;
    try {
      await api.deleteReceipt(groupId, e.receiptId);
      toast('Recibo apagado');
      reload();
    } catch (err) {
      toast((err as Error).message);
    }
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim()) return;
    setSending(true);
    try {
      await api.comment(groupId, expenseId, draft);
      setDraft('');
      reload();
    } catch (err) {
      toast((err as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="screen">
      <TopBar
        back={back}
        right={
          <>
            <Link to={`/grupos/${groupId}/despesas/${expenseId}/editar`} className="icon-btn" aria-label="Editar despesa">
              <Icon name="edit" />
            </Link>
            <button type="button" className="icon-btn" aria-label="Apagar despesa" onClick={() => void remove()} style={{ color: 'var(--deve)' }}>
              <Icon name="trash" />
            </button>
          </>
        }
      />
      <div className="content">
        <div style={{ padding: '0 4px' }}>
          <h1 className="page-title" style={{ fontSize: 24 }}>
            {e.description}
          </h1>
          <div className="big-number" style={{ fontSize: 34 }}>
            {formatBRL(e.amountCents)}
          </div>
          {(e.quantity > 1 || e.unitPriceCents !== null) && (
            <p className="page-sub" style={{ fontSize: 14 }}>
              {e.quantity} {e.quantity === 1 ? 'unidade' : 'unidades'}{e.unitPriceCents !== null ? ` · ${formatBRL(e.unitPriceCents)} por unidade` : ''}
            </p>
          )}
          <p className="page-sub" style={{ fontSize: 13 }}>
            {e.source === 'whatsapp' ? 'Lançada pelo WhatsApp' : 'Lançada'} por {e.createdByName} · {new Date(`${e.spentOn}T12:00:00`).toLocaleDateString('pt-BR')} · {e.category}
          </p>
        </div>

        <section className="card flush">
          {e.payers.map((p) => (
            <div key={p.memberId} className="row">
              <Avatar name={p.name} size="sm" me={p.name === 'Você'} of={e.avatars[p.memberId]} />
              <span className="grow" style={{ fontSize: 15 }}>
                <b>{p.name}</b> {p.name === 'Você' ? 'pagou' : 'pagou'} {formatBRL(p.cents)}
              </span>
            </div>
          ))}
          <div style={{ margin: '0 16px', borderTop: '1px solid var(--divisor)', padding: '10px 0 4px', fontSize: 13, fontWeight: 600, color: 'var(--mudo)' }}>
            {e.everyone ? 'Dividido entre todo o grupo (inclui quem entrar depois)' : MODE_TEXT[e.splitMode]}
          </div>
          {e.shares.map((s) => (
            <div key={s.memberId} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 16px', fontSize: 15 }} className={s.name === 'Você' ? 'neg' : ''}>
              <span style={{ fontWeight: s.name === 'Você' ? 700 : 400 }}>
                {s.name}
                {!e.everyone && e.splitMode === 'shares' && <span className="muted"> · {s.value} {s.value === 1 ? 'cota' : 'cotas'}</span>}
                {!e.everyone && e.splitMode === 'percent' && <span className="muted"> · {s.value / 100}%</span>}
              </span>
              <b>{formatBRL(s.cents)}</b>
            </div>
          ))}
          <div style={{ height: 8 }} />
        </section>

        {e.receiptId && (
          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <b>Foto do recibo</b>
            <a href={api.receiptImageUrl(groupId, e.receiptId)} target="_blank" rel="noreferrer">Abrir imagem do recibo</a>
            <button type="button" className="btn outline" onClick={() => void removeReceipt()}>Apagar recibo</button>
          </section>
        )}

        <h2 className="section-label">Comentários</h2>
        {e.comments.length === 0 && <p className="muted" style={{ margin: '0 4px', fontSize: 14 }}>Nenhum comentário ainda.</p>}
        {e.comments.map((c) => (
          <div key={c.id} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', justifyContent: c.name === 'Você' ? 'flex-end' : 'flex-start' }}>
            {c.name !== 'Você' && <Avatar name={c.name} size="sm" of={e.avatars[c.memberId]} />}
            <div className={`bubble ${c.name === 'Você' ? 'mine' : ''}`}>
              {c.body}
              <div style={{ fontSize: 12, opacity: 0.7, marginTop: 3 }}>
                {c.name} · {relativeTime(c.createdAt)}
              </div>
            </div>
          </div>
        ))}
      </div>
      <form className="bottom-bar" onSubmit={send} style={{ flexDirection: 'row', alignItems: 'center' }}>
        <label style={{ flex: 1 }}>
          <span className="sr-only">Escrever comentário</span>
          <input className="input" value={draft} onChange={(ev) => setDraft(ev.target.value)} placeholder="Escrever comentário" style={{ height: 48, borderRadius: 999 }} maxLength={500} />
        </label>
        <button className="icon-btn" aria-label="Enviar comentário" disabled={sending || !draft.trim()} style={{ width: 48, height: 48, background: 'var(--primaria)', color: 'var(--primaria-icone)' }}>
          <Icon name="send" />
        </button>
      </form>
    </main>
  );
}

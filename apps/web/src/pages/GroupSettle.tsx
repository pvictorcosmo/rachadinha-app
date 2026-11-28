import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { formatBRL } from '@rachadinha/shared';
import { api } from '../lib/api';
import { Avatar, ErrorState, Loading, Money, TopBar, useData, useToast } from '../ui/kit';

/** Balances of one group and who pays whom, with the "Simplificar dívidas" switch. */
export function GroupSettle() {
  const groupId = Number(useParams().groupId);
  const toast = useToast();
  const { data: group, error, loading, reload } = useData(() => api.group(groupId), [groupId]);
  const [explanation, setExplanation] = useState<Awaited<ReturnType<typeof api.explainBalance>> | null>(null);
  const [explaining, setExplaining] = useState(false);

  const back = `/grupos/${groupId}`;
  if (loading && !group) return <main className="screen"><TopBar title="Acertos" back={back} /><Loading /></main>;
  if (error || !group) return <main className="screen"><TopBar title="Acertos" back={back} /><ErrorState message={error ?? ''} retry={reload} /></main>;

  const nameOf = (id: number) => {
    const m = group.members.find((x) => x.id === id);
    return m?.isMe ? 'Você' : (m?.name ?? '');
  };
  const me = group.meMemberId;

  async function toggleSimplify() {
    try {
      await api.updateGroup(groupId, { simplifyDebts: !group!.simplifyDebts });
      reload();
    } catch (e) {
      toast((e as Error).message);
    }
  }

  async function explainBalance() {
    setExplaining(true);
    try {
      setExplanation(await api.explainBalance(groupId));
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setExplaining(false);
    }
  }

  return (
    <main className="screen">
      <TopBar title={group.name} back={back} />
      <div className="content">
        <h1 className="page-title" style={{ fontSize: 26 }}>
          Quem paga quem
        </h1>
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button type="button" className="btn outline" disabled={explaining} onClick={() => void explainBalance()}>
            {explaining ? 'Analisando seu saldo…' : 'Por que meu saldo está assim?'}
          </button>
          {explanation && (
            <div aria-live="polite">
              <p style={{ margin: '2px 0 10px', fontSize: 14, lineHeight: 1.5 }}>{explanation.explanation}</p>
              <p className="muted" style={{ margin: '0 0 10px', fontSize: 12, lineHeight: 1.45 }}>
                Base calculada pelo app: despesas {formatBRL(explanation.totals.expenseEffectCents, { signed: true })}; pagamentos feitos {formatBRL(explanation.totals.paymentsMadeCents)}; pagamentos recebidos {formatBRL(explanation.totals.paymentsReceivedCents)}. {explanation.source === 'rules' ? 'Explicação montada direto pelas contas do app.' : 'A IA não verifica transferências bancárias.'}
              </p>
              {explanation.expenses.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <b style={{ fontSize: 13 }}>Despesas que afetam seu saldo</b>
                  {explanation.expenses.map((expense) => (
                    <Link key={expense.id} to={`/grupos/${groupId}/despesas/${expense.id}`} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 13 }}>
                      <span>{expense.description} · {new Date(`${expense.spentOn}T12:00:00`).toLocaleDateString('pt-BR')}</span>
                      <b className={expense.effectCents > 0 ? 'pos' : 'neg'}>{formatBRL(expense.effectCents, { signed: true })}</b>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
        {group.transfers.length === 0 ? (
          <div className="card empty">Tudo certo por aqui. Ninguém deve nada.</div>
        ) : (
          group.transfers.map((t, i) => (
            <div key={i} className="card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Avatar name={nameOf(t.fromMemberId === me ? t.toMemberId : t.fromMemberId)} of={group.members.find((m) => m.id === (t.fromMemberId === me ? t.toMemberId : t.fromMemberId))} />
                <span style={{ flex: 1, fontSize: 15 }}>
                  <b>{nameOf(t.fromMemberId)}</b> paga <b>{nameOf(t.toMemberId)}</b>
                </span>
                <b className={`big-number ${t.fromMemberId === me ? 'neg' : t.toMemberId === me ? 'pos' : ''}`} style={{ fontSize: 20 }}>
                  {formatBRL(t.cents)}
                </b>
              </div>
              {t.fromMemberId === me && (
                <Link to={`/grupos/${groupId}/pagar/${t.toMemberId}?valor=${t.cents}`} className="btn lime small" style={{ width: '100%', marginTop: 12 }}>
                  Pagar com Pix
                </Link>
              )}
            </div>
          ))
        )}

        <button type="button" role="switch" aria-checked={group.simplifyDebts} className="card row" style={{ padding: '14px 16px' }} onClick={() => void toggleSimplify()}>
          <span className="grow">
            <span className="title" style={{ fontSize: 15, fontWeight: 700 }}>
              Simplificar dívidas
            </span>
            <span className="sub">
              {group.simplifyDebts
                ? `Ligado: ${group.transfers.length} Pix em vez de ${group.directTransferCount}. Ninguém paga nem recebe a mais.`
                : 'Desligado: cada um paga direto a quem pagou por ele.'}
            </span>
          </span>
          <span className="switch" />
        </button>

        <h2 className="section-label">Saldo de cada um</h2>
        <div className="card flush">
          {group.members.map((m) => (
            <div key={m.id} className="row">
              <Avatar name={m.name} size="sm" me={m.isMe} of={m} />
              <span className="grow title" style={{ fontSize: 15 }}>
                {m.isMe ? 'Você' : m.name}
                {!m.hasAccount && <span className="sub"> · ainda sem conta</span>}
              </span>
              <Money cents={m.balanceCents} />
            </div>
          ))}
        </div>
        <p className="muted" style={{ fontSize: 13, margin: '0 4px', lineHeight: 1.45 }}>
          Gasto do grupo: {formatBRL(group.totals.groupCents)} · sua parte: {formatBRL(group.totals.myShareCents)}. A soma dos saldos é sempre zero.
        </p>
      </div>
    </main>
  );
}

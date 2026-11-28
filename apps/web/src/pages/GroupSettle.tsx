import { Link, useParams } from 'react-router-dom';
import { formatBRL } from '@rachadinha/shared';
import { api } from '../lib/api';
import { Avatar, ErrorState, Loading, Money, TopBar, useData, useToast } from '../ui/kit';

/** Balances of one group and who pays whom, with the "Simplificar dívidas" switch. */
export function GroupSettle() {
  const groupId = Number(useParams().groupId);
  const toast = useToast();
  const { data: group, error, loading, reload } = useData(() => api.group(groupId), [groupId]);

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

  async function received(fromMemberId: number, cents: number) {
    if (!confirm(`Confirmar que ${nameOf(fromMemberId)} te pagou ${formatBRL(cents)}?`)) return;
    try {
      await api.settle(groupId, { fromMemberId, toMemberId: me, amountCents: cents, method: 'pix' });
      toast('Pagamento registrado');
      reload();
    } catch (e) {
      toast((e as Error).message);
    }
  }

  return (
    <main className="screen">
      <TopBar title={group.name} back={back} />
      <div className="content">
        <h1 className="page-title" style={{ fontSize: 26 }}>
          Quem paga quem
        </h1>
        {group.transfers.length === 0 ? (
          <div className="card empty">Tudo certo por aqui. Ninguém deve nada.</div>
        ) : (
          group.transfers.map((t, i) => (
            <div key={i} className="card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Avatar name={nameOf(t.fromMemberId === me ? t.toMemberId : t.fromMemberId)} />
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
              {t.toMemberId === me && (
                <button type="button" className="btn outline small" style={{ width: '100%', marginTop: 12 }} onClick={() => void received(t.fromMemberId, t.cents)}>
                  Já recebi
                </button>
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
              <Avatar name={m.name} size="sm" me={m.isMe} />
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

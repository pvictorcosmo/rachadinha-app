import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { formatBRL } from '@rachadinha/shared';
import { api } from '../lib/api';
import { Avatar, ErrorState, Icon, Loading, TopBar, useData, useToast } from '../ui/kit';

/** Pay one person: Pix "copia e cola" with the amount filled in, then confirm the payment. */
export function PixPage() {
  const params = useParams();
  const groupId = Number(params.groupId);
  const toMemberId = Number(params.toMemberId);
  const amountCents = Number(useSearchParams()[0].get('valor'));
  const navigate = useNavigate();
  const toast = useToast();
  const group = useData(() => api.group(groupId), [groupId]);
  const pix = useData(() => api.pix(groupId, toMemberId, amountCents), [groupId, toMemberId, amountCents]);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  const back = `/grupos/${groupId}/acertos`;
  if (group.loading && !group.data) return <main className="screen"><TopBar title="Pagar com Pix" back={back} /><Loading /></main>;
  if (group.error || !group.data) return <main className="screen"><TopBar title="Pagar com Pix" back={back} /><ErrorState message={group.error ?? ''} retry={group.reload} /></main>;

  const receiver = group.data.members.find((m) => m.id === toMemberId);
  const me = group.data.meMemberId;

  async function copy() {
    if (!pix.data) return;
    await navigator.clipboard.writeText(pix.data.copyPaste);
    setCopied(true);
  }

  async function paid(method: 'pix' | 'cash') {
    const methodLabel = method === 'pix' ? 'Pix' : 'dinheiro';
    if (!confirm(`Você pagou ${formatBRL(amountCents)} para ${receiver?.name} por ${methodLabel}? Seu saldo será atualizado imediatamente.`)) return;
    setBusy(true);
    try {
      await api.settle(groupId, { fromMemberId: me, toMemberId, amountCents, method });
      toast(`Pagamento de ${formatBRL(amountCents)} registrado`);
      navigate(`/grupos/${groupId}`, { replace: true });
    } catch (e) {
      toast((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="screen">
      <TopBar title="Pagar com Pix" back={back} />
      <div className="content">
        <div style={{ textAlign: 'center', padding: '6px 0 2px' }}>
          <span style={{ display: 'inline-flex' }}>
            <Avatar name={receiver?.name ?? ''} of={receiver} />
          </span>
          <div style={{ fontSize: 15, color: 'var(--mudo)', marginTop: 10 }}>Você paga {receiver?.name}</div>
          <div className="big-number" style={{ fontSize: 48 }}>
            {formatBRL(amountCents)}
          </div>
          <span className="pill" style={{ background: 'var(--branco)', color: 'var(--mudo)', marginTop: 6 }}>
            {group.data.name}
          </span>
        </div>

        {pix.loading && !pix.data ? (
          <div className="skeleton" style={{ height: 200 }} />
        ) : pix.error ? (
          <div className="card" style={{ fontSize: 15, lineHeight: 1.5 }}>
            {pix.error}
          </div>
        ) : pix.data ? (
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <button type="button" className="btn lime" onClick={() => void copy()}>
              <Icon name={copied ? 'check' : 'copy'} />
              {copied ? 'Código copiado' : 'Copiar código Pix'}
            </button>
            <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 10, fontSize: 15, lineHeight: 1.4 }}>
              {['Abra o app do seu banco', 'Escolha Pix copia e cola e cole. O valor já vem certo.', 'Volte aqui e toque em Já paguei'].map((step, i) => (
                <li key={i} style={{ display: 'flex', gap: 10 }}>
                  <span style={{ width: 24, height: 24, borderRadius: '50%', background: 'var(--primaria)', color: 'var(--primaria-icone)', display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 700, flex: 'none' }}>{i + 1}</span>
                  {step}
                </li>
              ))}
            </ol>
            <div style={{ fontSize: 14, display: 'flex', justifyContent: 'space-between', gap: 10, borderTop: '1px solid var(--divisor)', paddingTop: 10 }}>
              <span className="muted">Chave de {receiver?.name.split(' ')[0]}</span>
              <b style={{ wordBreak: 'break-all', textAlign: 'right' }}>{pix.data.key}</b>
            </div>
          </div>
        ) : null}
        <p className="muted" style={{ margin: '0 4px', fontSize: 13, lineHeight: 1.45 }}>
          O dinheiro vai direto do seu banco para {receiver?.name.split(' ')[0]}. O Rachadinha só registra o acerto.
        </p>
      </div>
      <div className="bottom-bar">
        <button type="button" className="btn" disabled={busy} onClick={() => void paid('pix')}>
          Confirmar que paguei
        </button>
        <button type="button" className="btn ghost" disabled={busy} onClick={() => void paid('cash')} style={{ height: 44 }}>
          Confirmar pagamento em dinheiro
        </button>
      </div>
    </main>
  );
}

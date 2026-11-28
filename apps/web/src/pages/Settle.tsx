import { useState } from 'react';
import { Link } from 'react-router-dom';
import { firstName, formatBRL, type GroupDetail } from '@rachadinha/shared';
import { api } from '../lib/api';
import { Avatar, ErrorState, Loading, TabBar, useData, useToast } from '../ui/kit';

interface Item {
  group: GroupDetail;
  otherId: number;
  otherName: string;
  cents: number;
  iPay: boolean;
}

async function loadItems(): Promise<Item[]> {
  const home = await api.home();
  const groups = await Promise.all(home.groups.filter((g) => g.myBalanceCents !== 0).map((g) => api.group(g.id)));
  return groups.flatMap((group) =>
    group.transfers
      .filter((t) => t.fromMemberId === group.meMemberId || t.toMemberId === group.meMemberId)
      .map((t) => {
        const iPay = t.fromMemberId === group.meMemberId;
        const otherId = iPay ? t.toMemberId : t.fromMemberId;
        return { group, otherId, otherName: group.members.find((m) => m.id === otherId)?.name ?? '', cents: t.cents, iPay };
      }),
  );
}

/** Every transfer that involves me, across all groups. */
export function Settle() {
  const toast = useToast();
  const { data, error, loading, reload } = useData(loadItems);
  const [tab, setTab] = useState<'out' | 'in'>('out');
  const [sendingReminder, setSendingReminder] = useState<string | null>(null);

  async function remind(item: Item) {
    const key = `${item.group.id}:${item.otherId}`;
    setSendingReminder(key);
    try {
      const result = await api.reminder(item.group.id, item.otherId);
      const delivered = [result.emailSent ? 'e-mail' : '', result.pushSent ? 'push' : ''].filter(Boolean).join(' e ');
      toast(`Lembrete enviado por ${delivered}${result.warnings.length ? `. ${result.warnings.join(' ')}` : ''}`);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setSendingReminder(null);
    }
  }

  async function received(item: Item) {
    if (!confirm(`Confirmar que ${item.otherName} te pagou ${formatBRL(item.cents)}?`)) return;
    try {
      await api.settle(item.group.id, { fromMemberId: item.otherId, toMemberId: item.group.meMemberId, amountCents: item.cents, method: 'pix' });
      toast('Pagamento registrado');
      reload();
    } catch (e) {
      toast((e as Error).message);
    }
  }

  const out = data?.filter((i) => i.iPay) ?? [];
  const inn = data?.filter((i) => !i.iPay) ?? [];
  const list = tab === 'out' ? out : inn;

  return (
    <main className="screen">
      <div style={{ padding: '20px 20px 0' }}>
        <h1 className="page-title">Acertos</h1>
        <p className="page-sub">Quem paga quem, com o menor número de Pix.</p>
      </div>
      {loading && !data ? (
        <Loading />
      ) : error ? (
        <ErrorState message={error} retry={reload} />
      ) : (
        <div className="content" style={{ paddingTop: 14 }}>
          <div className="segmented" role="tablist" aria-label="Ver">
            <button role="tab" aria-selected={tab === 'out'} onClick={() => setTab('out')}>
              Você paga · {out.length}
            </button>
            <button role="tab" aria-selected={tab === 'in'} onClick={() => setTab('in')}>
              Te pagam · {inn.length}
            </button>
          </div>
          {list.length === 0 && <div className="card empty">{tab === 'out' ? 'Você não deve nada a ninguém.' : 'Ninguém te deve nada.'}</div>}
          {list.map((item, i) => (
            <div key={i} className="card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Avatar name={item.otherName} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <b style={{ display: 'block', fontSize: 16 }}>{item.iPay ? `Pagar ${firstName(item.otherName)}` : `${firstName(item.otherName)} te paga`}</b>
                  <span className="sub muted" style={{ fontSize: 13 }}>
                    {item.group.name}
                  </span>
                </span>
                <b className={`big-number ${item.iPay ? 'neg' : 'pos'}`} style={{ fontSize: 21 }}>
                  {formatBRL(item.cents)}
                </b>
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                {item.iPay ? (
                  <>
                    <Link to={`/grupos/${item.group.id}/pagar/${item.otherId}?valor=${item.cents}`} className="btn lime small" style={{ flex: 1.3 }}>
                      Pagar com Pix
                    </Link>
                    <Link to={`/grupos/${item.group.id}/acertos`} className="btn outline small" style={{ flex: 1 }}>
                      Ver grupo
                    </Link>
                  </>
                ) : (
                  <>
                    <button type="button" className="btn small" style={{ flex: 1.3 }} disabled={sendingReminder === `${item.group.id}:${item.otherId}`} onClick={() => void remind(item)}>
                      {sendingReminder === `${item.group.id}:${item.otherId}` ? 'Enviando…' : 'Mandar lembrete'}
                    </button>
                    <button type="button" className="btn outline small" style={{ flex: 1 }} onClick={() => void received(item)}>
                      Já recebi
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      <TabBar />
    </main>
  );
}

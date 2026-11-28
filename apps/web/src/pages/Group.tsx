import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { formatBRL, type ExpenseListItem } from '@rachadinha/shared';
import { api } from '../lib/api';
import { Avatar, ErrorState, Icon, Loading, shortDate, TopBar, useData, useToast } from '../ui/kit';

type Filter = 'all' | 'mine' | 'whatsapp';

function monthLabel(isoDate: string) {
  const d = new Date(`${isoDate}T12:00:00`);
  return d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).replace(/^./, (c) => c.toUpperCase());
}

export function GroupPage() {
  const groupId = Number(useParams().groupId);
  const toast = useToast();
  const { data: group, error, loading, reload } = useData(() => api.group(groupId), [groupId]);
  const [filter, setFilter] = useState<Filter>('all');

  if (loading && !group) return <main className="screen"><TopBar back="/" /><Loading /></main>;
  if (error || !group) return <main className="screen"><TopBar back="/" /><ErrorState message={error ?? ''} retry={reload} /></main>;

  const inviteUrl = `${location.origin}/convite/${group.inviteToken}`;
  async function invite() {
    const text = `Entra no grupo "${group!.name}" do Rachadinha para a gente dividir as contas: ${inviteUrl}`;
    if (navigator.share) {
      await navigator.share({ title: group!.name, text, url: inviteUrl }).catch(() => {});
    } else {
      await navigator.clipboard.writeText(inviteUrl);
      toast('Link do convite copiado');
    }
  }

  const meId = group.meMemberId;
  const myTransfers = group.transfers.filter((t) => t.fromMemberId === meId || t.toMemberId === meId);
  const nameOf = (id: number) => group.members.find((m) => m.id === id)?.name ?? '';
  const firstTransfer = myTransfers[0];
  const expenses = group.expenses.filter((e) => (filter === 'mine' ? e.payerLabel === 'Você' : filter === 'whatsapp' ? e.source === 'whatsapp' : true));
  const byMonth = new Map<string, ExpenseListItem[]>();
  for (const e of expenses) byMonth.set(monthLabel(e.spentOn), [...(byMonth.get(monthLabel(e.spentOn)) ?? []), e]);

  return (
    <main className="screen">
      <TopBar
        back="/"
        right={
          <Link to={`/grupos/${groupId}/acertos`} className="icon-btn" aria-label="Saldos e acertos do grupo">
            <Icon name="swap" />
          </Link>
        }
      />
      <div style={{ padding: '4px 20px 0' }}>
        <h1 className="page-title" style={{ fontSize: 28 }}>
          {group.name}
        </h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
          <span style={{ display: 'flex' }} aria-hidden="true">
            {group.members.slice(0, 5).map((m, i) => (
              <span key={m.id} style={{ marginLeft: i ? -8 : 0, border: '2px solid var(--sereno)', borderRadius: '50%', display: 'flex' }}>
                <Avatar name={m.name} size="sm" me={m.isMe} />
              </span>
            ))}
          </span>
          <span style={{ fontSize: 14, color: 'var(--mudo)' }}>{group.members.length} pessoas</span>
          <button type="button" className="link-btn" style={{ marginLeft: 'auto', textDecoration: 'none' }} onClick={() => void invite()}>
            Convidar
          </button>
        </div>
      </div>

      <div className="content">
        <section className="card" style={{ display: 'flex', alignItems: 'center', gap: 12 }} aria-label="Seu saldo neste grupo">
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 13, color: 'var(--mudo)' }}>
              {group.myBalanceCents === 0
                ? 'Você está em dia'
                : firstTransfer
                  ? firstTransfer.fromMemberId === meId
                    ? `Você deve a ${nameOf(firstTransfer.toMemberId)}${myTransfers.length > 1 ? ' e outros' : ''}`
                    : `${nameOf(firstTransfer.fromMemberId)}${myTransfers.length > 1 ? ' e outros' : ''} te devem`
                  : 'Seu saldo'}
            </div>
            <div className={`big-number ${group.myBalanceCents > 0 ? 'pos' : group.myBalanceCents < 0 ? 'neg' : ''}`} style={{ fontSize: 26 }}>
              {formatBRL(group.myBalanceCents, { signed: true })}
            </div>
          </div>
          {group.myBalanceCents !== 0 && (
            <Link to={`/grupos/${groupId}/acertos`} className="btn lime small">
              Acertar
            </Link>
          )}
        </section>

        <div className="chips" role="group" aria-label="Filtrar despesas">
          {(
            [
              ['all', 'Todas'],
              ['mine', 'Pagas por mim'],
              ['whatsapp', 'Pelo WhatsApp'],
            ] as const
          ).map(([value, label]) => (
            <button key={value} type="button" className="chip" aria-pressed={filter === value} onClick={() => setFilter(value)}>
              {label}
            </button>
          ))}
        </div>

        {expenses.length === 0 ? (
          <div className="card empty">
            Nenhuma despesa ainda.
            <br />
            Lance a primeira aqui ou mande no WhatsApp: <b>mercado 240 todos</b>.
          </div>
        ) : (
          [...byMonth].map(([month, list]) => (
            <section key={month}>
              <h2 className="section-label" style={{ margin: '2px 4px 8px' }}>
                {month}
              </h2>
              <div className="card flush">
                {list.map((e) => {
                  const { day, month: m } = shortDate(e.spentOn);
                  return (
                    <Link key={e.id} to={`/grupos/${groupId}/despesas/${e.id}`} className="row">
                      <span style={{ width: 40, textAlign: 'center', flex: 'none' }}>
                        <span className="big-number" style={{ display: 'block', fontSize: 18 }}>
                          {day}
                        </span>
                        <span style={{ fontSize: 11, color: 'var(--mudo)' }}>{m}</span>
                      </span>
                      <span className="grow">
                        <span className="title" style={{ fontSize: 15 }}>
                          {e.description}
                        </span>
                        <span className="sub">
                          {e.payerLabel} pagou {formatBRL(e.amountCents)}
                          {e.everyone ? ' · todo o grupo' : ''}
                        </span>
                      </span>
                      <span style={{ textAlign: 'right', flex: 'none' }}>
                        <span className={`sub ${e.myEffectCents > 0 ? 'pos' : e.myEffectCents < 0 ? 'neg' : ''}`} style={{ display: 'block', fontSize: 12 }}>
                          {e.myEffectCents > 0 ? 'te devem' : e.myEffectCents < 0 ? 'você deve' : 'fora'}
                        </span>
                        <b className={`amount ${e.myEffectCents > 0 ? 'pos' : e.myEffectCents < 0 ? 'neg' : 'muted'}`} style={{ fontSize: 14 }}>
                          {formatBRL(Math.abs(e.myEffectCents))}
                        </b>
                      </span>
                    </Link>
                  );
                })}
              </div>
            </section>
          ))
        )}
        {group.settlements.length > 0 && (
          <section>
            <h2 className="section-label" style={{ margin: '2px 4px 8px' }}>
              Pagamentos
            </h2>
            <div className="card flush">
              {group.settlements.slice(0, 5).map((s) => (
                <div key={s.id} className="row">
                  <span className="grow">
                    <span className="title" style={{ fontSize: 15 }}>
                      {s.fromName} pagou {s.toName}
                    </span>
                    <span className="sub">{s.method === 'pix' ? 'Pix' : 'Dinheiro'}</span>
                  </span>
                  <b className="amount">{formatBRL(s.cents)}</b>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      <div className="bottom-bar">
        <Link to={`/grupos/${groupId}/nova-despesa`} className="btn">
          <span style={{ color: 'var(--limao)', display: 'flex' }}>
            <Icon name="plus" strokeWidth={2.2} />
          </span>
          Adicionar despesa
        </Link>
      </div>
    </main>
  );
}

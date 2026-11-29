import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { formatBRL, GROUP_ICONS, type ExpenseListItem } from '@rachadinha/shared';
import { api } from '../lib/api';
import { Avatar, ErrorState, Icon, Loading, shortDate, TopBar, useData, useToast } from '../ui/kit';
import { AvatarPicker } from '../ui/AvatarPicker';

type Filter = 'all' | 'mine' | 'whatsapp';

function monthLabel(isoDate: string) {
  const d = new Date(`${isoDate}T12:00:00`);
  return d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).replace(/^./, (c) => c.toUpperCase());
}

export function GroupPage() {
  const groupId = Number(useParams().groupId);
  const navigate = useNavigate();
  const toast = useToast();
  const { data: group, error, loading, reload } = useData(() => api.group(groupId), [groupId]);
  const { data: options } = useData(() => api.authOptions());
  const botOn = !!options?.whatsappBot;
  const [filter, setFilter] = useState<Filter>('all');
  const [groupName, setGroupName] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [groupActionBusy, setGroupActionBusy] = useState(false);

  useEffect(() => {
    if (group) setGroupName(group.name);
  }, [group?.name]);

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

  async function saveGroupName(event: FormEvent) {
    event.preventDefault();
    setSavingName(true);
    try {
      await api.updateGroup(groupId, { name: groupName });
      await reload();
      toast('Nome do grupo atualizado');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setSavingName(false);
    }
  }

  async function removeGroup() {
    if (!confirm(`Excluir "${group!.name}" e apagar permanentemente despesas, pagamentos e histórico de todas as pessoas? Essa ação não pode ser desfeita.`)) return;
    setGroupActionBusy(true);
    try {
      await api.deleteGroup(groupId);
      toast('Grupo excluído');
      navigate('/', { replace: true });
    } catch (e) {
      toast((e as Error).message);
      setGroupActionBusy(false);
    }
  }

  async function leaveGroup() {
    if (!confirm(`Sair de "${group!.name}"? O grupo e o histórico continuam disponíveis para as outras pessoas.`)) return;
    setGroupActionBusy(true);
    try {
      await api.leaveGroup(groupId);
      toast('Você saiu do grupo');
      navigate('/', { replace: true });
    } catch (e) {
      toast((e as Error).message);
      setGroupActionBusy(false);
    }
  }

  const meId = group.meMemberId;
  const myTransfers = group.transfers.filter((t) => t.fromMemberId === meId || t.toMemberId === meId);
  const nameOf = (id: number) => group.members.find((m) => m.id === id)?.name ?? '';
  const firstTransfer = myTransfers[0];
  const expenses = group.expenses.filter((e) => (filter === 'mine' ? e.payerLabel === 'Você' : filter === 'whatsapp' && botOn ? e.source === 'whatsapp' : true));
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Avatar name={group.name} square photo={group.imageUrl} icon={group.icon} />
          <h1 className="page-title" style={{ fontSize: 28, minWidth: 0 }}>
            {group.name}
          </h1>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
          <span style={{ display: 'flex' }} aria-hidden="true">
            {group.members.slice(0, 5).map((m, i) => (
              <span key={m.id} style={{ marginLeft: i ? -8 : 0, border: '2px solid var(--sereno)', borderRadius: '50%', display: 'flex' }}>
                <Avatar name={m.name} size="sm" me={m.isMe} of={m} />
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
        <details className="card">
          <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Configurações do grupo</summary>
          <div style={{ margin: '14px -16px 0' }}>
            <AvatarPicker
              title="Foto do grupo"
              hint="Qualquer pessoa do grupo pode trocar."
              name={group.name}
              square
              photoUrl={group.imageUrl}
              icon={group.icon}
              icons={GROUP_ICONS}
              onPhoto={async (photo) => {
                await api.setGroupPhoto(groupId, photo);
                reload();
              }}
              onRemovePhoto={async () => {
                await api.removeGroupPhoto(groupId);
                reload();
              }}
              onIcon={async (icon) => {
                await api.updateGroup(groupId, { icon });
                reload();
              }}
            />
          </div>
          {group.createdByMe ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 16 }}>
              <form onSubmit={saveGroupName} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <label className="field">
                  Nome do grupo
                  <input className="input" value={groupName} onChange={(event) => setGroupName(event.target.value)} maxLength={60} required />
                </label>
                <button className="btn outline" disabled={savingName || !groupName.trim() || groupName.trim() === group.name}>
                  {savingName ? 'Salvando…' : 'Salvar nome'}
                </button>
              </form>
              <button type="button" className="btn outline" style={{ color: 'var(--neg)' }} disabled={groupActionBusy} onClick={() => void removeGroup()}>
                {groupActionBusy ? 'Aguarde…' : 'Excluir grupo e todos os dados'}
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 14 }}>
              <p className="muted" style={{ margin: 0, fontSize: 14 }}>Você pode sair sem apagar o grupo nem o histórico das outras pessoas.</p>
              <button type="button" className="btn outline" disabled={groupActionBusy} onClick={() => void leaveGroup()}>
                {groupActionBusy ? 'Aguarde…' : 'Sair do grupo'}
              </button>
            </div>
          )}
        </details>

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

        <Link to={`/grupos/${groupId}/compras`} className="card row shop-entry">
          <span className="avatar square with-icon" aria-hidden="true">
            <Icon name="cart" size={22} />
          </span>
          <span className="grow">
            <span className="title">Lista de compras</span>
            <span className="sub">
              {group.shoppingPendingCount === 0 ? 'Nada faltando. Toque para colocar algo.' : group.shoppingPendingCount === 1 ? '1 item para comprar' : `${group.shoppingPendingCount} itens para comprar`}
            </span>
          </span>
          <Icon name="back" size={18} />
        </Link>

        <div className="chips" role="group" aria-label="Filtrar despesas">
          {(
            botOn
              ? [
                  ['all', 'Todas'],
                  ['mine', 'Pagas por mim'],
                  ['whatsapp', 'Pelo WhatsApp'],
                ] as const
              : [
                  ['all', 'Todas'],
                  ['mine', 'Pagas por mim'],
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
            {botOn ? <>Lance a primeira aqui ou mande no WhatsApp: <b>mercado 240 todos</b>.</> : 'Lance a primeira despesa por aqui.'}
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
                          {e.quantity > 1 ? ` · ${e.quantity} un.${e.unitPriceCents !== null ? ` × ${formatBRL(e.unitPriceCents)}/un.` : ''}` : ''}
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

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { firstName, formatBRL } from '@rachadinha/shared';
import { api } from '../lib/api';
import { useSession } from '../lib/session';
import { Avatar, balanceLabel, ErrorState, Icon, Loading, Money, TabBar, useData } from '../ui/kit';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Bom dia,' : h < 18 ? 'Boa tarde,' : 'Boa noite,';
}

export function Home() {
  const { user } = useSession();
  const { data, error, loading, reload } = useData(() => api.home());
  const [tab, setTab] = useState<'groups' | 'friends'>('groups');

  return (
    <main className="screen">
      <header style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '16px 20px 10px' }}>
        <Avatar name={user?.name ?? ''} me of={user} />
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 13, color: 'var(--mudo)' }}>{greeting()}</div>
          <div style={{ fontWeight: 700, fontSize: 17 }}>{firstName(user?.name ?? '')}</div>
        </div>
        {!user?.isGuest && (
          <Link to="/novo-grupo" className="btn outline small" style={{ height: 44 }}>
            <Icon name="plus" size={16} /> Grupo
          </Link>
        )}
      </header>

      {loading && !data ? (
        <Loading />
      ) : error ? (
        <ErrorState message={error} retry={reload} />
      ) : data ? (
        <div className="content">
          <section className="card hero" aria-label="Seu saldo">
            <div style={{ fontSize: 14, color: 'var(--mudo-claro)' }}>{data.totals.netCents >= 0 ? 'No total, te devem' : 'No total, você deve'}</div>
            <div className="big-number" style={{ fontSize: 44, color: 'var(--limao)', marginTop: 2 }}>
              {formatBRL(data.totals.netCents, { signed: true })}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
              <span className="pill" style={{ background: 'var(--mata-2)', color: '#E3F3E9' }}>
                te devem {formatBRL(data.totals.owedToMeCents)}
              </span>
              <span className="pill" style={{ background: 'var(--mata-2)', color: '#FFD2C2' }}>
                você deve {formatBRL(data.totals.iOweCents)}
              </span>
            </div>
            <Link to="/acertos" className="btn lime" style={{ marginTop: 16, height: 48, fontSize: 16 }}>
              Acertar contas
            </Link>
          </section>

          {!user?.isGuest && (
            <div className="segmented" role="tablist" aria-label="Ver">
              <button role="tab" aria-selected={tab === 'groups'} onClick={() => setTab('groups')}>
                Grupos
              </button>
              <button role="tab" aria-selected={tab === 'friends'} onClick={() => setTab('friends')}>
                Amigos
              </button>
            </div>
          )}

          {tab === 'groups' ? (
            data.groups.length ? (
              <div className="card flush">
                {data.groups.map((g) => (
                  <Link key={g.id} to={`/grupos/${g.id}`} className="row">
                    <Avatar name={g.name} square photo={g.imageUrl} emoji={g.emoji} />
                    <span className="grow">
                      <span className="title">{g.name}</span>
                      <span className="sub">{g.memberCount} pessoas</span>
                    </span>
                    <span style={{ textAlign: 'right' }}>
                      <span className="sub" style={{ display: 'block' }}>
                        {balanceLabel(g.myBalanceCents)}
                      </span>
                      {g.myBalanceCents !== 0 && <Money cents={g.myBalanceCents} />}
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="card empty">
                {user?.isGuest ? (
                  <>Este acesso está limitado ao grupo do convite.</>
                ) : (
                  <>
                    Você ainda não tem grupos.
                    <br />
                    Crie um para a casa, a viagem ou o bar de sexta.
                    <Link to="/novo-grupo" className="btn" style={{ marginTop: 16 }}>
                      Criar grupo
                    </Link>
                  </>
                )}
              </div>
            )
          ) : data.friends.length ? (
            <div className="card flush">
              {data.friends.map((f) => (
                <div key={f.key} className="row">
                  <Avatar name={f.name} of={f} />
                  <span className="grow">
                    <span className="title">{f.name}</span>
                    <span className="sub">
                      em {f.groupCount} {f.groupCount === 1 ? 'grupo' : 'grupos'}
                    </span>
                  </span>
                  <span style={{ textAlign: 'right' }}>
                    <span className="sub" style={{ display: 'block' }}>
                      {balanceLabel(f.balanceCents, 'them')}
                    </span>
                    <Money cents={f.balanceCents} />
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="card empty">Ninguém te deve e você não deve a ninguém.</div>
          )}
        </div>
      ) : null}
      <TabBar />
    </main>
  );
}

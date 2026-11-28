import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatBRL, type ActivityItem } from '@rachadinha/shared';
import { api } from '../lib/api';
import { ErrorState, Loading, relativeTime, TabBar, useData } from '../ui/kit';

const FILTERS = [
  ['all', 'Tudo'],
  ['expense', 'Despesas'],
  ['payment', 'Pagamentos'],
  ['other', 'Outros'],
] as const;

const ICON: Record<ActivityItem['kind'], { text: string; bg: string; fg: string }> = {
  expense_added: { text: '+', bg: 'var(--limao)', fg: 'var(--mata)' },
  expense_edited: { text: '✎', bg: '#DDE9F8', fg: '#244F86' },
  expense_deleted: { text: '−', bg: 'var(--deve-fundo)', fg: 'var(--deve)' },
  settlement_added: { text: '✓', bg: 'var(--recebe-fundo)', fg: 'var(--recebe)' },
  comment_added: { text: '“', bg: '#DDE9F8', fg: '#244F86' },
  member_joined: { text: '@', bg: '#E7E2F6', fg: '#4E3F94' },
  group_created: { text: '★', bg: '#F2E6D3', fg: '#6E4A1E' },
};

export function Activity() {
  const { data, error, loading, reload } = useData(() => api.activity());
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>('all');
  const list = (data ?? []).filter((a) =>
    filter === 'all'
      ? true
      : filter === 'expense'
        ? a.kind === 'expense_added' || a.kind === 'expense_edited' || a.kind === 'expense_deleted'
        : filter === 'payment'
          ? a.kind === 'settlement_added'
          : a.kind === 'comment_added' || a.kind === 'member_joined' || a.kind === 'group_created',
  );
  return (
    <main className="screen">
      <div style={{ padding: '20px 20px 0' }}>
        <h1 className="page-title">Atividade</h1>
        <p className="page-sub">Tudo o que mudou nos seus grupos, e quem fez.</p>
      </div>
      <div className="content" style={{ paddingTop: 14 }}>
        <div className="chips" role="group" aria-label="Filtrar">
          {FILTERS.map(([value, label]) => (
            <button key={value} type="button" className="chip" aria-pressed={filter === value} onClick={() => setFilter(value)}>
              {label}
            </button>
          ))}
        </div>
        {loading && !data ? (
          <Loading />
        ) : error ? (
          <ErrorState message={error} retry={reload} />
        ) : list.length === 0 ? (
          <div className="card empty">Nada por aqui ainda.</div>
        ) : (
          list.map((a) => {
            const icon = ICON[a.kind];
            return (
              <Link key={a.id} to={`/grupos/${a.groupId}`} className="card" style={{ display: 'flex', gap: 12, alignItems: 'flex-start', textDecoration: 'none', borderRadius: 20, padding: '12px 14px' }}>
                <span className="avatar square" style={{ width: 40, height: 40, background: icon.bg, color: icon.fg, fontSize: 18 }} aria-hidden="true">
                  {icon.text}
                </span>
                <span style={{ flex: 1, minWidth: 0, fontSize: 14, lineHeight: 1.4 }}>
                  <b>{a.actorName}</b> {a.text}
                  <span style={{ display: 'block', fontSize: 13, color: 'var(--mudo)', marginTop: 2 }}>
                    {a.groupName} · {relativeTime(a.createdAt)}
                  </span>
                </span>
                {a.myEffectCents ? (
                  <b className={`amount ${a.myEffectCents > 0 ? 'pos' : 'neg'}`} style={{ fontSize: 14 }}>
                    {formatBRL(a.myEffectCents, { signed: true })}
                  </b>
                ) : null}
              </Link>
            );
          })
        )}
      </div>
      <TabBar />
    </main>
  );
}

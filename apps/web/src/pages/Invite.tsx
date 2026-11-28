import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { firstName } from '@rachadinha/shared';
import { api } from '../lib/api';
import { useSession } from '../lib/session';
import { Avatar, ErrorState, Loading, Logo, useData } from '../ui/kit';

/** /convite/:token — "Quem é você?": claim a name already in the group or join as someone new. */
export function InvitePage() {
  const token = useParams().token ?? '';
  const navigate = useNavigate();
  const { user, ready } = useSession();
  const { data, error, loading, reload } = useData(() => api.invite(token), [token, user?.id]);
  const [choice, setChoice] = useState<number | 'new' | null>(null);
  const [busy, setBusy] = useState(false);
  const [joinError, setJoinError] = useState('');

  if (!ready || (loading && !data)) return <main className="screen"><Loading /></main>;
  if (error || !data) return <main className="screen"><ErrorState message={error ?? ''} retry={reload} /></main>;
  if (data.alreadyMember) return <Navigate to={`/grupos/${data.groupId}`} replace />;

  const free = data.members.filter((m) => !m.hasAccount);
  const selected = choice === 'new' ? null : data.members.find((m) => m.id === choice);

  async function join() {
    if (!user) {
      navigate(`/entrar?depois=${encodeURIComponent(`/convite/${token}`)}`);
      return;
    }
    setBusy(true);
    setJoinError('');
    try {
      const { groupId } = await api.join(token, choice === 'new' || choice === null ? {} : { memberId: choice });
      navigate(`/grupos/${groupId}`, { replace: true });
    } catch (e) {
      setJoinError((e as Error).message);
      setBusy(false);
      reload();
    }
  }

  const cta = !user ? 'Entrar com meu celular' : selected ? `Sou ${firstName(selected.name)}, entrar` : 'Entrar no grupo';
  return (
    <main className="screen">
      <div className="dark" style={{ background: 'var(--mata)', color: '#fff', padding: '24px 24px 30px', borderRadius: '0 0 28px 28px' }}>
        <Logo size={24} onDark />
        <p style={{ margin: '22px 0 4px', fontSize: 15, color: '#C9DAD1' }}>{data.invitedBy ? `${data.invitedBy} chamou você para` : 'Você foi chamado para'}</p>
        <h1 className="big-number" style={{ margin: 0, fontSize: 30 }}>
          {data.groupName}
        </h1>
        <p style={{ margin: '10px 0 0', fontSize: 14, color: '#C9DAD1' }}>
          {data.members.length} pessoas · {data.expenseCount} despesas
        </p>
      </div>
      <div className="content" style={{ paddingTop: 22 }}>
        <h2 className="big-number" style={{ margin: '0 4px', fontSize: 22 }}>
          Quem é você?
        </h2>
        {free.map((m) => (
          <button
            key={m.id}
            type="button"
            aria-pressed={choice === m.id}
            onClick={() => setChoice(m.id)}
            className="card row"
            style={{ border: `2px solid ${choice === m.id ? 'var(--mata)' : 'transparent'}`, minHeight: 68, borderRadius: 20 }}
          >
            <Avatar name={m.name} />
            <span className="grow">
              <span className="title">{m.name}</span>
              <span className="sub">ainda não entrou</span>
            </span>
          </button>
        ))}
        <button
          type="button"
          aria-pressed={choice === 'new'}
          onClick={() => setChoice('new')}
          className="card row"
          style={{ border: `2px solid ${choice === 'new' ? 'var(--mata)' : 'transparent'}`, minHeight: 60, borderRadius: 20, fontWeight: 600 }}
        >
          Não estou na lista: entrar como pessoa nova
        </button>
        {joinError && (
          <p className="error-text" role="alert">
            {joinError}
          </p>
        )}
      </div>
      <div className="bottom-bar">
        <button type="button" className="btn" disabled={busy || (!!user && choice === null && free.length > 0)} onClick={() => void join()}>
          {cta}
        </button>
        <span className="muted" style={{ fontSize: 13, textAlign: 'center' }}>
          {user ? 'Você entra com sua conta.' : 'Você recebe um código no WhatsApp. Sem senha.'} <Link to="/">Início</Link>
        </span>
      </div>
    </main>
  );
}

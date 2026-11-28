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
  const { user, ready, refresh } = useSession();
  const { data, error, loading, reload } = useData(() => api.invite(token), [token, user?.id]);
  const [choice, setChoice] = useState<number | 'new' | null>(null);
  const [guestName, setGuestName] = useState('');
  const [busy, setBusy] = useState(false);
  const [joinError, setJoinError] = useState('');

  if (!ready || (loading && !data)) return <main className="screen"><Loading /></main>;
  if (error || !data) return <main className="screen"><ErrorState message={error ?? ''} retry={reload} /></main>;
  if (data.alreadyMember) return <Navigate to={`/grupos/${data.groupId}`} replace />;

  const free = data.members.filter((m) => !m.claimed);
  const selected = choice === 'new' ? null : data.members.find((m) => m.id === choice);

  async function join() {
    setBusy(true);
    setJoinError('');
    try {
      if (!user) {
        const { groupId } = await api.join(token, choice === 'new' ? { name: guestName.trim() } : { memberId: choice ?? undefined });
        await refresh();
        navigate(`/grupos/${groupId}`, { replace: true });
        return;
      }
      const { groupId } = await api.join(token, choice === 'new' || choice === null ? {} : { memberId: choice });
      navigate(`/grupos/${groupId}`, { replace: true });
    } catch (e) {
      setJoinError((e as Error).message);
      setBusy(false);
      reload();
    }
  }

  const guestNameMissing = !user && choice === 'new' && !guestName.trim();
  const cta = !user
    ? choice === 'new'
      ? guestNameMissing
        ? 'Diga seu nome'
        : 'Continuar sem criar conta'
      : selected
        ? `Sou ${firstName(selected.name)}, continuar`
        : 'Escolha seu nome'
    : selected
      ? `Sou ${firstName(selected.name)}, entrar`
      : 'Entrar no grupo';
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
        {!user && choice === 'new' && (
          <label className="field">
            Como podemos te chamar?
            <input className="input" autoComplete="name" value={guestName} onChange={(event) => setGuestName(event.target.value)} placeholder="Paulo" />
          </label>
        )}
        {joinError && (
          <p className="error-text" role="alert">
            {joinError}
          </p>
        )}
      </div>
      <div className="bottom-bar">
        <button type="button" className="btn" disabled={busy || guestNameMissing || choice === null} onClick={() => void join()}>
          {cta}
        </button>
        <span className="muted" style={{ fontSize: 13, textAlign: 'center' }}>
          {user ? 'Você entra com sua conta.' : 'Sem cadastro agora. Se quiser, crie uma conta depois para usar outros grupos.'} <Link to="/">Início</Link>
          {!user && (
            <>
              <br />
              Já tem conta? <Link to={`/entrar?depois=${encodeURIComponent(`/convite/${token}`)}`}>Entrar</Link>
            </>
          )}
        </span>
      </div>
    </main>
  );
}

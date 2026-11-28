import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useSession } from '../lib/session';
import { TopBar, useData } from '../ui/kit';

/** E-mail and password (create account or log in), plus "Entrar com Google" when it is configured. */
export function Login() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('depois') ?? '/';
  const { setUser } = useSession();
  const options = useData(() => api.authOptions());
  const [mode, setMode] = useState<'login' | 'signup'>(params.get('modo') === 'criar' ? 'signup' : 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const [error, setError] = useState(params.get('erro') === 'google' ? 'Não deu para entrar com o Google. Tente de novo.' : '');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const { user } = mode === 'signup' ? await api.signup(name, email, password) : await api.login(email, password);
      setUser(user);
      navigate(next, { replace: true });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const google = options.data?.google;
  const ready = email.includes('@') && password.length >= (mode === 'signup' ? 8 : 1) && (mode === 'login' || name.trim());
  return (
    <main className="screen">
      <TopBar back="/bem-vindo" />
      <form className="content" onSubmit={submit} style={{ padding: '8px 24px 24px' }}>
        <h1 className="page-title">{mode === 'signup' ? 'Criar sua conta' : 'Entrar'}</h1>
        <div className="segmented" role="tablist" aria-label="Escolha">
          <button type="button" role="tab" aria-selected={mode === 'login'} onClick={() => setMode('login')}>
            Já tenho conta
          </button>
          <button type="button" role="tab" aria-selected={mode === 'signup'} onClick={() => setMode('signup')}>
            Criar conta
          </button>
        </div>

        {google && (
          <>
            <a className="btn outline" href={api.googleUrl(next)}>
              <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.8 6C12.3 13.6 17.7 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4 7.1-10 7.1-17.5z" />
                <path fill="#FBBC05" d="M10.4 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.7l7.8-6z" />
                <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.7-4.1-13.6-9.8l-7.8 6C6.6 42.6 14.6 48 24 48z" />
              </svg>
              Continuar com Google
            </a>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--mudo)', fontSize: 13 }}>
              <span style={{ flex: 1, height: 1, background: 'var(--borda)' }} />
              ou com e-mail
              <span style={{ flex: 1, height: 1, background: 'var(--borda)' }} />
            </div>
          </>
        )}

        {mode === 'signup' && (
          <label className="field">
            Seu nome (como os amigos te chamam)
            <input className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Victor Cosmo" />
          </label>
        )}
        <label className="field">
          E-mail
          <input className="input" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@email.com" />
        </label>
        <label className="field">
          Senha
          <span style={{ display: 'flex', gap: 8 }}>
            <input
              className="input"
              type={showPassword ? 'text' : 'password'}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'signup' ? 'Pelo menos 8 caracteres' : ''}
            />
            <button type="button" className="btn outline small" style={{ height: 52, flex: 'none' }} onClick={() => setShowPassword((v) => !v)} aria-pressed={showPassword}>
              {showPassword ? 'Esconder' : 'Mostrar'}
            </button>
          </span>
        </label>

        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}

        {mode === 'login' && (
          <>
            <button type="button" className="link-btn" style={{ alignSelf: 'flex-start', padding: '10px 0' }} onClick={() => setShowForgot((v) => !v)} aria-expanded={showForgot}>
              Esqueci minha senha
            </button>
            {showForgot && (
              <p className="card" style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>
                {google
                  ? 'Toque em "Continuar com Google" usando o mesmo e-mail da sua conta. Depois troque a senha em Conta.'
                  : 'Por enquanto não dá para recuperar a senha sozinho. Fale com quem administra o app.'}
              </p>
            )}
          </>
        )}

        <div style={{ flex: 1 }} />
        <button className="btn" disabled={busy || !ready}>
          {busy ? 'Um instante…' : mode === 'signup' ? 'Criar conta' : 'Entrar'}
        </button>
      </form>
    </main>
  );
}

import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { formatPhone } from '@rachadinha/shared';
import { api } from '../lib/api';
import { useSession } from '../lib/session';
import { TopBar } from '../ui/kit';

type Step = 'phone' | 'code';

/** Login without password: phone → 6-digit code on WhatsApp → (first time) name. */
export function Login() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('depois') ?? '/';
  const { setUser } = useSession();
  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState('');
  const [normalized, setNormalized] = useState('');
  const [isNewUser, setIsNewUser] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function sendCode(event?: FormEvent) {
    event?.preventDefault();
    setError('');
    setBusy(true);
    try {
      const result = await api.requestCode(phone);
      setNormalized(result.phone);
      setIsNewUser(result.isNewUser);
      setStep('code');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function verify(event: FormEvent) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const { user } = await api.verifyCode(normalized, code, isNewUser ? name : undefined);
      setUser(user);
      navigate(next, { replace: true });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (step === 'phone') {
    return (
      <main className="screen">
        <TopBar back="/bem-vindo" />
        <form className="content" onSubmit={sendCode} style={{ padding: '12px 24px 24px' }}>
          <h1 className="page-title">Qual é o seu celular?</h1>
          <p className="page-sub" style={{ marginTop: -4 }}>
            Mandamos um código no WhatsApp. Sem senha para lembrar.
          </p>
          <label className="field">
            Celular com DDD
            <input className="input" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="(85) 9 8812-4410" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          {error && (
            <p className="error-text" role="alert">
              {error}
            </p>
          )}
          <div style={{ flex: 1 }} />
          <button className="btn" disabled={busy || phone.replace(/\D/g, '').length < 10}>
            {busy ? 'Enviando…' : 'Receber código no WhatsApp'}
          </button>
        </form>
      </main>
    );
  }

  const canSubmit = code.length === 6 && (!isNewUser || name.trim().length > 0);
  return (
    <main className="screen">
      <TopBar back={true} />
      <form className="content" onSubmit={verify} style={{ padding: '12px 24px 24px' }}>
        <h1 className="page-title">Digite o código</h1>
        <p className="page-sub" style={{ marginTop: -4 }}>
          Mandamos 6 números no WhatsApp do <b style={{ color: 'var(--mata)' }}>{formatPhone(normalized)}</b>.
        </p>
        <label className="field">
          <span className="sr-only">Código de 6 números</span>
          <input
            className="input"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            style={{ height: 64, fontSize: 30, fontWeight: 700, letterSpacing: '0.5em', textAlign: 'center', fontFamily: 'var(--display)' }}
            placeholder="······"
          />
        </label>
        {isNewUser && (
          <label className="field">
            Seu nome (como os amigos te chamam)
            <input className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Victor Cosmo" />
          </label>
        )}
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
          <button type="button" className="link-btn" onClick={() => void sendCode()} disabled={busy}>
            Mandar de novo
          </button>
          <button type="button" className="link-btn" onClick={() => setStep('phone')}>
            Trocar número
          </button>
        </div>
        <div style={{ flex: 1 }} />
        <button className="btn" disabled={busy || !canSubmit}>
          {busy ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </main>
  );
}

import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useSession } from '../lib/session';
import { Logo } from '../ui/kit';

export function Welcome() {
  const { user, ready } = useSession();
  const [params] = useSearchParams();
  const next = params.get('depois') ?? '/';
  if (ready && user) return <Navigate to={next} replace />;
  const loginLink = `/entrar?depois=${encodeURIComponent(next)}`;
  return (
    <main className="screen dark" style={{ padding: '28px 24px calc(32px + env(safe-area-inset-bottom))' }}>
      <Logo size={32} onDark />
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 300 }} aria-hidden="true">
        <div style={{ position: 'relative', width: 300, height: 280 }}>
          <div style={{ position: 'absolute', left: 18, top: 20, width: 230, background: 'var(--mata-2)', borderRadius: 24, padding: '16px 18px', transform: 'rotate(-6deg)' }}>
            <div style={{ fontSize: 13, color: 'var(--mudo-claro)' }}>Pizza de sexta</div>
            <div className="big-number" style={{ fontSize: 30, marginTop: 2 }}>R$ 154,00</div>
          </div>
          <div style={{ position: 'absolute', right: 6, top: 130, width: 200, background: '#fff', color: 'var(--mata)', borderRadius: 24, padding: '16px 18px', transform: 'rotate(5deg)' }}>
            <div style={{ fontSize: 13, color: 'var(--mudo)' }}>Cada um paga</div>
            <div className="big-number" style={{ fontSize: 30, marginTop: 2 }}>R$ 51,33</div>
            <span className="pill" style={{ marginTop: 10, background: 'var(--limao)' }}>Pix pronto</span>
          </div>
        </div>
      </div>
      <h1 className="big-number" style={{ margin: 0, fontSize: 40, lineHeight: 1.02 }}>
        Dividir a conta
        <br />
        sem <span style={{ color: 'var(--limao)' }}>climão</span>.
      </h1>
      <p style={{ margin: '14px 0 28px', fontSize: 17, lineHeight: 1.45, color: '#C9DAD1' }}>Lance o gasto, o app calcula quem deve quanto e você acerta no Pix.</p>
      <Link to={`${loginLink}&modo=criar`} className="btn lime">
        Começar
      </Link>
      <Link to={loginLink} className="btn ghost" style={{ marginTop: 6 }}>
        Já tenho conta
      </Link>
    </main>
  );
}

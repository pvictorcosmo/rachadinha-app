import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatPhone, type PixKeyType } from '@rachadinha/shared';
import { api } from '../lib/api';
import { useSession } from '../lib/session';
import { Avatar, TabBar, useToast } from '../ui/kit';

const KEY_TYPES: [PixKeyType, string][] = [
  ['phone', 'Celular'],
  ['cpf', 'CPF'],
  ['email', 'E-mail'],
  ['random', 'Aleatória'],
  ['cnpj', 'CNPJ'],
];

/** Number of the Rachadinha bot on WhatsApp (set VITE_WHATSAPP_NUMBER at build time). */
const BOT_NUMBER = (import.meta.env.VITE_WHATSAPP_NUMBER as string | undefined)?.replace(/\D/g, '');

export function Account() {
  const { user, setUser } = useSession();
  const navigate = useNavigate();
  const toast = useToast();
  const [name, setName] = useState(user?.name ?? '');
  const [pixKey, setPixKey] = useState(user?.pixKey ?? '');
  const [pixKeyType, setPixKeyType] = useState<PixKeyType>(user?.pixKeyType ?? 'phone');
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const { user: updated } = await api.updateMe({ name, pixKey: pixKey.trim() || null, pixKeyType });
      setUser(updated);
      toast('Dados salvos');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await api.logout().catch(() => {});
    setUser(null);
    navigate('/bem-vindo', { replace: true });
  }

  if (!user) return null;
  return (
    <main className="screen">
      <div style={{ padding: '20px 20px 0', display: 'flex', alignItems: 'center', gap: 12 }}>
        <Avatar name={user.name} me />
        <div>
          <h1 className="page-title" style={{ fontSize: 26 }}>
            {user.name}
          </h1>
          <p className="page-sub" style={{ margin: 0 }}>
            {formatPhone(user.phone)}
          </p>
        </div>
      </div>
      <div className="content" style={{ paddingTop: 16 }}>
        <section className="card hero" aria-label="Lançar pelo WhatsApp">
          <b style={{ fontSize: 17 }}>Lance pelo WhatsApp</b>
          <p style={{ margin: '6px 0 12px', color: '#C9DAD1', fontSize: 15, lineHeight: 1.45 }}>
            Mande no privado do Rachadinha, do jeito que você fala:
            <br />
            <b style={{ color: 'var(--limao)' }}>leite 100 todos</b> · <b style={{ color: 'var(--limao)' }}>uber 32 eu e diego</b> · <b style={{ color: 'var(--limao)' }}>saldo</b>
          </p>
          {BOT_NUMBER ? (
            <a className="btn lime" style={{ height: 48, fontSize: 16 }} href={`https://wa.me/${BOT_NUMBER}?text=${encodeURIComponent('oi')}`}>
              Abrir conversa no WhatsApp
            </a>
          ) : (
            <p style={{ margin: 0, fontSize: 13, color: '#C9DAD1' }}>O número do bot aparece aqui quando o WhatsApp estiver configurado.</p>
          )}
        </section>

        <form className="card" onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <label className="field">
            Seu nome
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="field">
            Sua chave Pix
            <span style={{ fontWeight: 400, color: 'var(--mudo)', fontSize: 13 }}>Para os amigos te pagarem com o valor já preenchido.</span>
          </div>
          <div className="chips" role="group" aria-label="Tipo de chave">
            {KEY_TYPES.map(([value, label]) => (
              <button key={value} type="button" className="chip" aria-pressed={pixKeyType === value} onClick={() => setPixKeyType(value)}>
                {label}
              </button>
            ))}
          </div>
          <label className="field">
            <span className="sr-only">Chave Pix</span>
            <input className="input" value={pixKey} onChange={(e) => setPixKey(e.target.value)} placeholder={pixKeyType === 'email' ? 'voce@email.com' : pixKeyType === 'cpf' ? '000.000.000-00' : pixKeyType === 'random' ? 'chave aleatória' : '(85) 9 8812-4410'} />
          </label>
          <button className="btn" disabled={busy}>
            {busy ? 'Salvando…' : 'Salvar'}
          </button>
        </form>

        <button type="button" className="btn outline" onClick={() => void logout()}>
          Sair
        </button>
      </div>
      <TabBar />
    </main>
  );
}

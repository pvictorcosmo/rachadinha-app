import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatPhone, PERSON_EMOJIS, type PixKeyType } from '@rachadinha/shared';
import { api } from '../lib/api';
import { useSession } from '../lib/session';
import { Avatar, TabBar, useData, useToast } from '../ui/kit';
import { readTheme, saveTheme, type ThemeChoice } from '../lib/theme';
import { AvatarPicker } from '../ui/AvatarPicker';

const THEMES: [ThemeChoice, string][] = [
  ['auto', 'Automático'],
  ['light', 'Claro'],
  ['dark', 'Escuro'],
];

const KEY_TYPES: [PixKeyType, string][] = [
  ['phone', 'Celular'],
  ['cpf', 'CPF'],
  ['email', 'E-mail'],
  ['random', 'Aleatória'],
  ['cnpj', 'CNPJ'],
];

/** Number of the Rachadinha bot on WhatsApp (set VITE_WHATSAPP_NUMBER at build time; the bot is optional). */
const BOT_NUMBER = (import.meta.env.VITE_WHATSAPP_NUMBER as string | undefined)?.replace(/\D/g, '');

export function Account() {
  const { user, setUser } = useSession();
  const navigate = useNavigate();
  const toast = useToast();
  const options = useData(() => api.authOptions());
  const notificationConfig = useData(() => api.notificationConfig());
  const [theme, setTheme] = useState<ThemeChoice>(readTheme);
  const [name, setName] = useState(user?.name ?? '');
  const [pixKey, setPixKey] = useState(user?.pixKey ?? '');
  const [pixKeyType, setPixKeyType] = useState<PixKeyType>(user?.pixKeyType ?? 'phone');
  const [phone, setPhone] = useState(user?.phone ? formatPhone(user.phone) : '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [guestPassword, setGuestPassword] = useState('');
  const [email, setEmail] = useState('');
  const [accountPassword, setAccountPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [pushEnabled, setPushEnabled] = useState<boolean | null>(null);
  const botOn = !!options.data?.whatsappBot;

  useEffect(() => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      setPushEnabled(false);
      return;
    }
    navigator.serviceWorker
      .register('/sw.js')
      .then((registration) => registration.pushManager.getSubscription())
      .then((subscription) => setPushEnabled(!!subscription))
      .catch((error: unknown) => {
        console.error('Could not inspect push subscription', error);
        setPushEnabled(false);
      });
  }, []);

  async function togglePush() {
    setBusy(true);
    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        throw new Error('Este navegador não oferece notificações push.');
      }
      const registration = await navigator.serviceWorker.register('/sw.js');
      const current = await registration.pushManager.getSubscription();
      if (current) {
        await api.unsubscribePush(current.endpoint);
        await current.unsubscribe();
        setPushEnabled(false);
        toast('Notificações desativadas neste aparelho');
        return;
      }
      const vapidPublicKey = notificationConfig.data?.vapidPublicKey;
      if (!vapidPublicKey) throw new Error('Notificações push ainda não estão configuradas.');
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') throw new Error('Permita notificações no navegador para ativá-las.');
      const applicationServerKey = Uint8Array.from(atob(vapidPublicKey.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0));
      const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
      await api.subscribePush(subscription.toJSON());
      setPushEnabled(true);
      toast('Notificações ativadas neste aparelho');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const { user: updated } = await api.updateMe({ name, pixKey: pixKey.trim() || null, pixKeyType, ...(botOn ? { phone: phone.trim() || null } : {}) });
      setUser(updated);
      toast('Dados salvos');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function savePassword(event: FormEvent) {
    event.preventDefault();
    try {
      const { user: updated } = await api.changePassword(user?.hasPassword ? currentPassword : undefined, newPassword);
      if (updated) setUser(updated);
      setCurrentPassword('');
      setNewPassword('');
      toast('Senha trocada');
    } catch (e) {
      toast((e as Error).message);
    }
  }

  async function createAccount(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const { user: updated } = await api.signup(name, email, accountPassword);
      setUser(updated);
      setAccountPassword('');
      toast('Conta criada. Agora você pode participar de outros grupos.');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function saveGuestPassword(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await api.setGuestPassword(guestPassword);
      setGuestPassword('');
      toast('Senha de acesso salva');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    if ('serviceWorker' in navigator && 'PushManager' in window) {
      try {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) {
          await api.unsubscribePush(subscription.endpoint);
          await subscription.unsubscribe();
        }
      } catch (e) {
        toast(`Não foi possível desativar as notificações: ${(e as Error).message}`);
      }
    }
    await api.logout().catch(() => {});
    setUser(null);
    navigate('/bem-vindo', { replace: true });
  }

  if (!user) return null;
  return (
    <main className="screen">
      <div style={{ padding: '20px 20px 0', display: 'flex', alignItems: 'center', gap: 12 }}>
        <Avatar name={user.name} me of={user} />
        <div style={{ minWidth: 0 }}>
          <h1 className="page-title" style={{ fontSize: 26 }}>
            {user.name}
          </h1>
          <p className="page-sub" style={{ margin: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {user.isGuest ? 'Acesso de convidado · só neste grupo' : user.email}
          </p>
        </div>
      </div>
      <div className="content" style={{ paddingTop: 16 }}>
        <AvatarPicker
          title="Sua foto"
          hint="Aparece para as pessoas dos seus grupos."
          name={user.name}
          me
          photoUrl={user.avatarUrl}
          emoji={user.avatarEmoji}
          emojis={PERSON_EMOJIS}
          onPhoto={async (photo) => setUser((await api.setMyPhoto(photo)).user)}
          onRemovePhoto={async () => setUser((await api.removeMyPhoto()).user)}
          onEmoji={async (avatarEmoji) => setUser((await api.updateMe({ avatarEmoji })).user)}
        />

        {user.isGuest && (
          <>
            <form className="card" onSubmit={saveGuestPassword} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <b style={{ fontSize: 17 }}>Senha para voltar a este grupo</b>
              <span style={{ color: 'var(--mudo)', fontSize: 14 }}>Use o mesmo link de convite e esta senha para entrar novamente. Mínimo de 8 caracteres.</span>
              <label className="field">
                Senha do grupo
                <input className="input" type="password" autoComplete="new-password" value={guestPassword} onChange={(event) => setGuestPassword(event.target.value)} minLength={8} maxLength={200} required />
              </label>
              <button className="btn outline" disabled={busy || guestPassword.length < 8}>
                {busy ? 'Salvando…' : 'Salvar senha'}
              </button>
            </form>
            <form className="card" onSubmit={createAccount} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <b style={{ fontSize: 17 }}>Quer usar outros grupos?</b>
              <span style={{ color: 'var(--mudo)', fontSize: 14 }}>Crie uma conta para guardar seu acesso e participar de mais grupos. Seu lugar neste grupo será mantido.</span>
              <label className="field">
                E-mail
                <input className="input" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
              </label>
              <label className="field">
                Senha
                <input className="input" type="password" autoComplete="new-password" value={accountPassword} onChange={(event) => setAccountPassword(event.target.value)} placeholder="Pelo menos 8 caracteres" required />
              </label>
              <button className="btn" disabled={busy || !name.trim() || !email.includes('@') || accountPassword.length < 8}>
                {busy ? 'Criando…' : 'Criar conta'}
              </button>
            </form>
          </>
        )}
        {botOn && (
          <section className="card hero" aria-label="Lançar pelo WhatsApp">
            <b style={{ fontSize: 17 }}>Lance pelo WhatsApp</b>
            <p style={{ margin: '6px 0 12px', color: '#C9DAD1', fontSize: 15, lineHeight: 1.45 }}>
              Cadastre seu celular abaixo e mande no privado do Rachadinha: <b style={{ color: 'var(--limao)' }}>leite 100 todos</b>
            </p>
            {BOT_NUMBER && (
              <a className="btn lime" style={{ height: 48, fontSize: 16 }} href={`https://wa.me/${BOT_NUMBER}?text=${encodeURIComponent('oi')}`}>
                Abrir conversa no WhatsApp
              </a>
            )}
          </section>
        )}

        {notificationConfig.data?.pushEnabled && (
          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <b style={{ fontSize: 17 }}>Lembretes neste aparelho</b>
            <span className="muted" style={{ fontSize: 14 }}>Receba notificações quando alguém enviar um lembrete de acerto. O navegador pode pedir sua permissão.</span>
            {('serviceWorker' in navigator && 'PushManager' in window) ? (
              <button type="button" className={pushEnabled ? 'btn outline' : 'btn'} disabled={busy || pushEnabled === null} onClick={() => void togglePush()}>
                {busy ? 'Aguarde…' : pushEnabled === null ? 'Verificando…' : pushEnabled ? 'Desativar notificações' : 'Ativar notificações push'}
              </button>
            ) : <span className="muted" style={{ fontSize: 13 }}>Este navegador não oferece notificações push.</span>}
          </section>
        )}

        <form className="card" onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <label className="field">
            Seu nome
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          {botOn && (
            <label className="field">
              Celular com DDD (para o bot)
              <input className="input" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="(85) 9 8812-4410" />
            </label>
          )}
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
            <input
              className="input"
              value={pixKey}
              onChange={(e) => setPixKey(e.target.value)}
              placeholder={pixKeyType === 'email' ? 'voce@email.com' : pixKeyType === 'cpf' ? '000.000.000-00' : pixKeyType === 'random' ? 'chave aleatória' : '(85) 9 8812-4410'}
            />
          </label>
          <button className="btn" disabled={busy}>
            {busy ? 'Salvando…' : 'Salvar'}
          </button>
        </form>

        {!user.isGuest && <form className="card" onSubmit={savePassword} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <b style={{ fontSize: 16 }}>{user.hasPassword ? 'Trocar senha' : 'Criar uma senha'}</b>
          {user.hasPassword && (
            <label className="field">
              Senha atual
              <input className="input" type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
            </label>
          )}
          <label className="field">
            Nova senha
            <input className="input" type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Pelo menos 8 caracteres" />
          </label>
          <button className="btn outline" disabled={newPassword.length < 8 || (user.hasPassword && !currentPassword)}>
            Salvar senha
          </button>
        </form>}

        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <b style={{ fontSize: 17 }}>Aparência</b>
          <span className="muted" style={{ fontSize: 14 }}>No automático, o app segue o modo claro ou escuro do seu celular.</span>
          <div className="segmented" role="group" aria-label="Aparência do app">
            {THEMES.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={theme === value}
                onClick={() => {
                  setTheme(value);
                  saveTheme(value);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        <button type="button" className="btn outline" onClick={() => void logout()}>
          Sair
        </button>
      </div>
      <TabBar />
    </main>
  );
}

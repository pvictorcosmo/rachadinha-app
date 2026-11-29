import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AVATAR_ICONS, formatBRL, initials, isAvatarIcon, type AvatarIcon } from '@rachadinha/shared';

/** Small building blocks shared by every screen (Mata e Limão palette, see styles.css). */

const ICONS = {
  back: 'M10 3 5 8l5 5',
  close: 'm4 4 8 8M12 4l-8 8',
  plus: 'M8 3v10M3 8h10',
  minus: 'M3 8h10',
  home: 'M2 7.5 8 2.5l6 5V14H10v-4H6v4H2V7.5Z',
  swap: 'M2 5h11l-3-3M14 11H3l3 3',
  pulse: 'M1.5 8h3l2-5 3 10 2-5h3',
  user: 'M8 8.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2.5 14.5c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5',
  copy: 'M5 5h9v9H5zM11 5V3.5A1.5 1.5 0 0 0 9.5 2h-6A1.5 1.5 0 0 0 2 3.5v6A1.5 1.5 0 0 0 3.5 11H5',
  check: 'm3 8 3.5 3.5L13 5',
  trash: 'M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.7 9h5.6l.7-9',
  edit: 'm10.5 2.5 3 3M2 14l3.2-.7L13.5 5a1.8 1.8 0 0 0-2.5-2.5L2.7 10.8 2 14Z',
  camera: 'M2 5h2.5l1-1.5h5L11.5 5H14v8H2V5Zm4 4a2 2 0 1 0 4 0 2 2 0 0 0-4 0Z',
  sparkles: 'M8 1.5 9.5 6.5 14.5 8 9.5 9.5 8 14.5 6.5 9.5 1.5 8 6.5 6.5 8 1.5ZM12.5 1 13.2 3.3 15.5 4 13.2 4.7 12.5 7 11.8 4.7 9.5 4 11.8 3.3 12.5 1ZM3 10.5 3.8 12.5 5.8 13 3.8 13.5 3 15.5 2.2 13.5.2 13 2.2 12.5 3 10.5Z',
  send: 'M2 8h11M9 4l4 4-4 4',
  share: 'M8 2v8M5 5l3-3 3 3M3 9v4h10V9',
  chat: 'M2.5 3h11v8h-6l-3 2.5V11h-2z',
  cart: 'M1.5 2.5h2l1.6 8h7.4l1.5-6H4.2M6.5 13.5h.01M11.5 13.5h.01',
  gear: 'M8 5.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4ZM8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4',
} as const;

export function Icon({ name, size = 20, strokeWidth = 1.7 }: { name: keyof typeof ICONS; size?: number; strokeWidth?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

export function Logo({ size = 28, onDark = false }: { size?: number; onDark?: boolean }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontFamily: 'var(--display)', fontWeight: 700, fontSize: size * 0.75, letterSpacing: '-0.03em', color: onDark ? '#fff' : 'var(--tinta)' }}>
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="11" fill="#C6EF5E" />
        <path d="M13.2 2.5 10.6 9l3 2.6-3.4 9.9" fill="none" stroke="#12332C" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      rachadinha
    </span>
  );
}

const AVATAR_COLORS = [
  ['#C6EF5E', '#12332C'],
  ['#FCE9E1', '#8E3418'],
  ['#DDE9F8', '#244F86'],
  ['#F2E6D3', '#6E4A1E'],
  ['#E7E2F6', '#4E3F94'],
] as const;

/**
 * Photo first, then one of the app icons, then initials on a color picked from the name.
 * `of` takes anything with avatarUrl / avatarIcon (a member, a friend, the logged user).
 */
export function Avatar({
  name,
  size = 'md',
  square = false,
  me = false,
  photo,
  icon,
  of,
}: {
  name: string;
  size?: 'md' | 'sm' | 'lg';
  square?: boolean;
  me?: boolean;
  photo?: string | null;
  icon?: string | null;
  of?: { avatarUrl: string | null; avatarIcon: string | null } | null;
}) {
  const url = photo ?? of?.avatarUrl ?? null;
  const iconKey = icon ?? of?.avatarIcon ?? null;
  const [broken, setBroken] = useState<string | null>(null);
  const hash = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const [bg, fg] = me ? AVATAR_COLORS[0] : AVATAR_COLORS[1 + (hash % (AVATAR_COLORS.length - 1))];
  const className = `avatar ${size === 'md' ? '' : size} ${square ? 'square' : ''}`;
  if (url && broken !== url) {
    return (
      <span className={`${className} photo`} aria-hidden="true">
        <img src={url} alt="" loading="lazy" decoding="async" onError={() => setBroken(url)} />
      </span>
    );
  }
  if (isAvatarIcon(iconKey)) {
    return (
      <span className={`${className} with-icon ${me ? 'mine' : ''}`} aria-hidden="true">
        <AvatarGlyph icon={iconKey} />
      </span>
    );
  }
  return (
    <span className={className} style={{ background: bg, color: fg }} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

/** One of the people/group icons, sized by the surrounding avatar or button (CSS). */
export function AvatarGlyph({ icon }: { icon: AvatarIcon }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={AVATAR_ICONS[icon].path} />
    </svg>
  );
}

/** Money with sign and color: green receives, coral pays — always with + or −, never color alone. */
export function Money({ cents, signed = true, className = '' }: { cents: number; signed?: boolean; className?: string }) {
  const tone = cents > 0 ? 'pos' : cents < 0 ? 'neg' : 'muted';
  return <span className={`amount ${signed ? tone : ''} ${className}`}>{formatBRL(cents, { signed })}</span>;
}

export function balanceLabel(cents: number, perspective: 'me' | 'them' = 'me') {
  if (cents === 0) return 'tudo certo';
  if (perspective === 'me') return cents > 0 ? 'te devem' : 'você deve';
  return cents > 0 ? 'te deve' : 'você deve';
}

export function TopBar({ title, back, right }: { title?: string; back?: string | true; right?: ReactNode }) {
  const navigate = useNavigate();
  return (
    <header className="topbar">
      {back ? (
        typeof back === 'string' ? (
          <Link to={back} className="icon-btn" aria-label="Voltar">
            <Icon name="back" />
          </Link>
        ) : (
          <button type="button" className="icon-btn" aria-label="Voltar" onClick={() => navigate(-1)}>
            <Icon name="back" />
          </button>
        )
      ) : (
        <span className="spacer" />
      )}
      <h1>{title}</h1>
      {right ?? <span className="spacer" />}
    </header>
  );
}

export function TabBar() {
  const { pathname } = useLocation();
  const tab = (to: string, label: string, icon: keyof typeof ICONS) => (
    <Link to={to} className="tab" aria-current={pathname === to ? 'page' : undefined}>
      <Icon name={icon} size={22} strokeWidth={pathname === to ? 2 : 1.5} />
      {label}
    </Link>
  );
  return (
    <nav className="tabbar" aria-label="Principal">
      {tab('/', 'Início', 'home')}
      {tab('/acertos', 'Acertos', 'swap')}
      <Link to="/nova-despesa" className="fab" aria-label="Nova despesa">
        <Icon name="plus" size={26} strokeWidth={2.2} />
      </Link>
      {tab('/atividade', 'Atividade', 'pulse')}
      {tab('/conta', 'Conta', 'user')}
    </nav>
  );
}

export function Loading() {
  return (
    <div className="content" aria-busy="true" aria-label="Carregando">
      <div className="skeleton" style={{ height: 160 }} />
      <div className="skeleton" style={{ height: 48 }} />
      <div className="skeleton" style={{ height: 220 }} />
    </div>
  );
}

export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="empty" role="alert">
      <p style={{ margin: '0 0 12px' }}>{message}</p>
      {retry && (
        <button type="button" className="btn outline small" onClick={retry}>
          Tentar de novo
        </button>
      )}
    </div>
  );
}

/** Loads data for a screen; `reload` refetches after a change. */
export function useData<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: true });
  const run = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: undefined }));
    load().then(
      (data) => setState({ data, loading: false }),
      (error: Error) => setState({ error: error.message, loading: false }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(run, [run]);
  return { ...state, reload: run };
}

const ToastContext = createContext<(message: string) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), 3200);
    return () => clearTimeout(t);
  }, [message]);
  return (
    <ToastContext.Provider value={setMessage}>
      {children}
      <div aria-live="polite">{message && <div className="toast">{message}</div>}</div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

/** "2026-11-27" → "27 nov" */
export function shortDate(isoDate: string) {
  const d = new Date(`${isoDate.slice(0, 10)}T12:00:00`);
  return { day: String(d.getDate()), month: d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '') };
}

export function relativeTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return 'agora';
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

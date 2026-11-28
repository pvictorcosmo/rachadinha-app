import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import type { UserView } from '@rachadinha/shared';
import { api } from './api';

interface Session {
  user: UserView | null;
  ready: boolean;
  setUser(user: UserView | null): void;
  refresh(): Promise<void>;
}

const SessionContext = createContext<Session>({ user: null, ready: false, setUser: () => {}, refresh: async () => {} });

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserView | null>(null);
  const [ready, setReady] = useState(false);
  const refresh = useCallback(async () => {
    try {
      setUser((await api.me()).user);
    } catch {
      setUser(null);
    } finally {
      setReady(true);
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  return <SessionContext.Provider value={{ user, ready, setUser, refresh }}>{children}</SessionContext.Provider>;
}

export const useSession = () => useContext(SessionContext);

/** Screens that need a logged-in person; others are sent to /entrar and come back after. */
export function RequireUser({ children }: { children: ReactNode }) {
  const { user, ready } = useSession();
  const location = useLocation();
  if (!ready) return null;
  if (!user) return <Navigate to={`/bem-vindo?depois=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  return <>{children}</>;
}

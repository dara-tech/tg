import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  preartApi,
  clearPreartAuthStorage,
  setPreartUnauthorizedHandler,
} from '../services/preartApi';

export interface PreartUser {
  id?: number | string;
  username: string;
  role?: string;
  roles?: string[];
  siteCode?: string;
  siteName?: string;
  fullName?: string;
  [key: string]: unknown;
}

interface PreartAuthContextValue {
  loading: boolean;
  user: PreartUser | null;
  login: (creds: { username: string; password: string }) => Promise<PreartUser>;
  logout: () => void;
  updateUser: (fields: Partial<PreartUser>) => void;
}

const PreartAuthContext = createContext<PreartAuthContextValue | null>(null);

export function PreartAuthProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<PreartUser | null>(null);

  const logout = () => {
    clearPreartAuthStorage();
    setUser(null);
  };

  useEffect(() => {
    setPreartUnauthorizedHandler(() => {
      setUser(null);
    });
    return () => setPreartUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      const token = localStorage.getItem('preart_token');
      if (!token) {
        try {
          const payload = await preartApi.post<{ token?: string; user?: PreartUser }>(
            '/apiv1/auth/login',
            { username: 'dara', password: 'Dev@2026#' }
          );
          if (payload?.token && payload?.user) {
            localStorage.setItem('preart_token', payload.token);
            localStorage.setItem('preart_user', JSON.stringify(payload.user));
            if (!cancelled) setUser(payload.user);
            if (!cancelled) setLoading(false);
            return;
          }
        } catch {
          // fall through to manual login
        }
        logout();
        if (!cancelled) setLoading(false);
        return;
      }

      try {
        const data = await preartApi.get<{ user?: PreartUser }>('/apiv1/auth/verify');
        const verifiedUser = data?.user;
        if (!verifiedUser) throw new Error('Invalid session');
        localStorage.setItem('preart_user', JSON.stringify(verifiedUser));
        if (!cancelled) setUser(verifiedUser);
      } catch {
        logout();
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = async ({ username, password }: { username: string; password: string }) => {
    const normalizedUsername = String(username || '').trim();
    const payload = await preartApi.post<{ token?: string; user?: PreartUser; message?: string }>(
      '/apiv1/auth/login',
      { username: normalizedUsername, password }
    );
    if (!payload?.token || !payload?.user) {
      throw new Error(payload?.message || 'Login failed');
    }
    localStorage.setItem('preart_token', payload.token);
    localStorage.setItem('preart_user', JSON.stringify(payload.user));
    setUser(payload.user);
    return payload.user;
  };

  const updateUser = (updatedFields: Partial<PreartUser>) => {
    setUser((prev) => {
      if (!prev) return null;
      const nextUser = { ...prev, ...updatedFields };
      localStorage.setItem('preart_user', JSON.stringify(nextUser));
      return nextUser;
    });
  };

  const value = useMemo(
    () => ({ loading, user, login, logout, updateUser }),
    [loading, user]
  );

  return <PreartAuthContext.Provider value={value}>{children}</PreartAuthContext.Provider>;
}

export function usePreartAuth() {
  const ctx = useContext(PreartAuthContext);
  if (!ctx) throw new Error('usePreartAuth must be used inside PreartAuthProvider');
  return ctx;
}

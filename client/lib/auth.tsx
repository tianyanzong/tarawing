'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { api, ApiError, endSession, finishLeaving } from '@/lib/api';
import {
  dropOldTokens, dropSession, hasSession, keepSession, sessionEnd, sessionKey, type Who,
} from '@/lib/authStorage';
import type { User } from '@/lib/types';

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous' | 'error';

export interface AdminIdentity {
  id: string;
  username: string;
  role: 'super' | 'admin';
  permissions: string[];
  isSuper: boolean;
}

interface AuthContextValue<T> {
  status: AuthStatus;
  session: T | null;
  error: string | null;
  /** After the server has set the cookie: `expiresAt` is when it ends. */
  signIn: (expiresAt: number, session?: T) => Promise<void>;
  signOut: () => void;
  refresh: () => Promise<void>;
  updateSession: (session: T) => void;
}

const ENDPOINT: Record<Who, string> = { user: '/api/auth/me', admin: '/api/admin/me' };

const UserAuthContext = createContext<AuthContextValue<User> | undefined>(undefined);
const AdminAuthContext = createContext<AuthContextValue<AdminIdentity> | undefined>(undefined);

function useSession<T>(who: Who): AuthContextValue<T> {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [session, setSession] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    dropOldTokens();
    if (!hasSession(who)) {
      finishLeaving(who);
      setSession(null);
      setError(null);
      setStatus('anonymous');
      return;
    }

    try {
      const nextSession = await api.get<T>(ENDPOINT[who], who === 'admin');
      setSession(nextSession);
      setError(null);
      setStatus('authenticated');
    } catch (e) {
      if (e instanceof ApiError && [401, 403].includes(e.status)) {
        dropSession(who);
        setSession(null);
        setError(null);
        setStatus('anonymous');
        return;
      }

      setSession(null);
      setError(e instanceof ApiError ? e.message : 'Could not verify this session.');
      setStatus('error');
    }
  }, [who]);

  useEffect(() => {
    void refresh();

    function handleStorage(event: StorageEvent) {
      if (event.key === sessionKey(who)) void refresh();
    }

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [refresh, who]);

  useEffect(() => {
    if (status !== 'authenticated') return;

    let timer: number | undefined;
    const checkExpiry = () => {
      const expiresAt = sessionEnd(who);
      if (!expiresAt) return;

      const remaining = expiresAt - Date.now();
      if (remaining <= 0) {
        dropSession(who);
        setSession(null);
        setError(null);
        setStatus('anonymous');
        return;
      }

      timer = window.setTimeout(checkExpiry, Math.min(remaining, 2_147_000_000));
    };

    checkExpiry();
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [status, who]);

  const signIn = useCallback(async (expiresAt: number, nextSession?: T) => {
    keepSession(who, expiresAt);
    setError(null);

    if (nextSession) {
      setSession(nextSession);
      setStatus('authenticated');
      return;
    }

    setStatus('loading');
    try {
      const loadedSession = await api.get<T>(ENDPOINT[who], who === 'admin');
      setSession(loadedSession);
      setStatus('authenticated');
    } catch (e) {
      dropSession(who);
      setSession(null);
      setStatus('anonymous');
      throw e;
    }
  }, [who]);

  const signOut = useCallback(() => {
    dropSession(who);
    endSession(who);
    setSession(null);
    setError(null);
    setStatus('anonymous');
  }, [who]);

  const updateSession = useCallback((nextSession: T) => {
    setSession(nextSession);
    setStatus('authenticated');
  }, []);

  return useMemo(() => ({
    status,
    session,
    error,
    signIn,
    signOut,
    refresh,
    updateSession,
  }), [error, refresh, session, signIn, signOut, status, updateSession]);
}

export function UserAuthProvider({ children }: { children: React.ReactNode }) {
  const value = useSession<User>('user');
  return <UserAuthContext.Provider value={value}>{children}</UserAuthContext.Provider>;
}

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const value = useSession<AdminIdentity>('admin');
  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
}

export function useUserAuth() {
  const value = useContext(UserAuthContext);
  if (!value) throw new Error('useUserAuth must be used inside UserAuthProvider');
  return value;
}

export function useAdminAuth() {
  const value = useContext(AdminAuthContext);
  if (!value) throw new Error('useAdminAuth must be used inside AdminAuthProvider');
  return value;
}

/** With several domains any one is enough, as with `requirePerm` on the server. */
export function hasPerm(admin: AdminIdentity | null, domain: string | string[]) {
  if (!admin) return false;
  return admin.isSuper || [domain].flat().some((one) => admin.permissions.includes(one));
}

export function AdminGuard({ children }: { children: React.ReactNode }) {
  const { status, error, refresh } = useAdminAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === 'anonymous') router.replace('/admin/login');
  }, [router, status]);

  if (status === 'loading') {
    return <div className="container page-top--roomy"><p className="form-note">Checking credentials...</p></div>;
  }
  if (status === 'error') {
    return (
      <div className="container page-top--roomy">
        <p className="form-error">{error}</p>
        <button className="btn btn-ghost" onClick={() => refresh()}>Try again</button>
      </div>
    );
  }
  if (status !== 'authenticated') return null;
  return <>{children}</>;
}

type CrossRoleStatus = 'idle' | 'checking' | 'none' | 'user';

export function AdminAccessGate({ children }: { children: React.ReactNode }) {
  const { status: adminStatus, refresh } = useAdminAuth();
  const pathname = usePathname();
  const router = useRouter();
  const previousPathname = useRef(pathname);
  const [crossRoleStatus, setCrossRoleStatus] = useState<CrossRoleStatus>('idle');

  useEffect(() => {
    if (previousPathname.current === pathname) return;
    previousPathname.current = pathname;
    if (adminStatus === 'authenticated') void refresh();
  }, [adminStatus, pathname, refresh]);

  useEffect(() => {
    if (adminStatus === 'authenticated') {
      setCrossRoleStatus('idle');
      if (pathname === '/admin/login') router.replace('/admin');
      return;
    }
    if (adminStatus !== 'anonymous') return;

    if (!hasSession('user')) {
      setCrossRoleStatus('none');
      if (pathname !== '/admin/login') router.replace('/admin/login');
      return;
    }

    let active = true;
    setCrossRoleStatus('checking');
    api.get<User>('/api/auth/me')
      .then(() => {
        if (!active) return;
        setCrossRoleStatus('user');
        router.replace('/');
      })
      .catch((error) => {
        if (!active) return;
        if (error instanceof ApiError && [401, 403].includes(error.status)) {
          dropSession('user');
        }
        setCrossRoleStatus('none');
        if (pathname !== '/admin/login') router.replace('/admin/login');
      });

    return () => {
      active = false;
    };
  }, [adminStatus, pathname, router]);

  const checking = (
    <div className="container page-top--roomy">
      <p className="form-note">Checking access...</p>
    </div>
  );

  if (adminStatus === 'loading') return checking;
  if (adminStatus === 'authenticated') {
    return pathname === '/admin/login' ? checking : <>{children}</>;
  }
  if (adminStatus === 'anonymous') {
    if (crossRoleStatus === 'idle' || crossRoleStatus === 'checking') return checking;
    if (crossRoleStatus === 'user') return null;
    return pathname === '/admin/login' ? <>{children}</> : checking;
  }
  return <>{children}</>;
}

export function UserWorkspaceGuard({ children }: { children: React.ReactNode }) {
  const { status: adminStatus } = useAdminAuth();
  const router = useRouter();

  useEffect(() => {
    if (adminStatus === 'authenticated') router.replace('/');
  }, [adminStatus, router]);

  if (adminStatus === 'loading') {
    return (
      <div className="container page-top">
        <p className="form-note">Checking workspace access...</p>
      </div>
    );
  }
  if (adminStatus === 'authenticated') return null;
  return <>{children}</>;
}

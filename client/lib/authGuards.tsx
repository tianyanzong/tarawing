'use client';
// What a page does about who is signed in: wait, send them to sign in, or show itself.
import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import { useAdminAuth } from '@/lib/auth';
import { dropSession, hasSession } from '@/lib/authStorage';
import type { User } from '@/lib/types';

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
      // eslint-disable-next-line react-hooks/set-state-in-effect -- starts the next check afresh after signing out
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

'use client';
import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { hasPerm, useAdminAuth } from '@/lib/auth';
import BrandLogo from '@/components/BrandLogo';

const NAV: { href: string; label: string; perm?: string | string[]; also?: string }[] = [
  { href: '/admin', label: 'Overview' },
  { href: '/admin/users', label: 'Users', perm: 'users' },
  { href: '/admin/messages', label: 'Messages', perm: 'users' },
  { href: '/admin/orders', label: 'Orders', perm: 'orders' },
  { href: '/admin/readings', label: 'Readings', perm: 'readings' },
  { href: '/admin/deep-insights', label: 'Deep Insights Queue', perm: ['readings', 'orders'] },
  { href: '/admin/consultations', label: 'Consultations', perm: 'consults' },
  { href: '/admin/content', label: 'Content & FAQ', perm: 'content' },
  { href: '/admin/membership', label: 'Products', perm: 'settings', also: '/admin/promotions' },
  { href: '/admin/settings', label: 'Settings', perm: 'settings' },
  { href: '/admin/visitors', label: 'Visitors', perm: 'settings' },
  { href: '/admin/ai-usage', label: 'AI usage', perm: 'settings' },
  { href: '/admin/monitor', label: 'Monitor', perm: 'settings' },
];

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const { session: admin, signOut } = useAdminAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const isOn = (n: (typeof NAV)[number]) => n.href === pathname || n.also === pathname;
  const current = NAV.find(isOn)?.label
    ?? (pathname === '/admin/admins' ? 'Admin accounts' : pathname === '/admin/stripe' ? 'Stripe' : 'Sign-in and security');

  return (
    <div className="container admin-layout">
      <aside className="admin-sidebar">
        <div className="admin-brand">
          <BrandLogo variant="square" priority />
          <div>
            <div className="admin-brand__title">Tarawing Admin</div>
            <div className="form-note">{admin?.username} · {admin?.role}</div>
          </div>
        </div>
        <button type="button" className="menu-toggle admin-menu-toggle" aria-expanded={open} aria-controls="admin-menu"
          onClick={() => setOpenOn(open ? null : pathname)}>
          {open ? 'Close menu' : `${current} · Menu`}
        </button>
        <div id="admin-menu" className={`admin-menu${open ? ' is-open' : ''}`}
          onClick={(e) => { if ((e.target as HTMLElement).closest('a')) setOpenOn(null); }}>
        <nav className="admin-nav">
          {NAV.filter((n) => !n.perm || hasPerm(admin, n.perm)).map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={`admin-nav__link${isOn(n) ? ' is-active' : ''}`}
            >
              {n.label}
            </Link>
          ))}
          {admin?.isSuper && (
            <Link
              href="/admin/stripe"
              className={`admin-nav__link${pathname === '/admin/stripe' ? ' is-active' : ''}`}
            >
              Stripe
            </Link>
          )}
          {admin?.isSuper && (
            <Link
              href="/admin/admins"
              className={`admin-nav__link${pathname === '/admin/admins' ? ' is-active' : ''}`}
            >
              Admin accounts
            </Link>
          )}
          <Link
            href="/admin/account"
            className={`admin-nav__link${pathname === '/admin/account' ? ' is-active' : ''}`}
          >
            Sign-in and security
          </Link>
        </nav>
        <button
          className="btn btn-ghost admin-signout"
          onClick={() => { signOut(); router.push('/admin/login'); }}
        >
          Sign out
        </button>
        </div>
      </aside>
      <div>{children}</div>
    </div>
  );
}

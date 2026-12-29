'use client';
import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import NoticeBell from '@/features/notices/NoticeBell';
import { useUserAuth } from '@/lib/auth';
import { useConsultationsOpen } from '@/lib/useSiteFeatures';
import BrandLogo from './BrandLogo';

function UserIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="3.4" />
      <path d="M5 20c0-4 3.2-6.5 7-6.5s7 2.5 7 6.5" />
    </svg>
  );
}

export default function Nav() {
  const router = useRouter();
  const { status, session, signOut } = useUserAuth();
  const pathname = usePathname();
  // Phones show the links on request; going to another page closes them.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const consultationsOpen = useConsultationsOpen();

  return (
    <div className="site-nav-outer">
      <nav className="site-nav">
        <Link href="/" className="brand" aria-label="Tarawing home">
          <BrandLogo variant="horizontal" priority />
        </Link>
        <button type="button" className="menu-toggle" aria-expanded={open} aria-controls="site-menu"
          onClick={() => setOpenOn(open ? null : pathname)}>
          {open ? 'Close' : 'Menu'}
        </button>
        {status === 'authenticated' && session && <NoticeBell key={session.id} />}
        <div id="site-menu" className={`nav-links${open ? ' is-open' : ''}`}
          onClick={(e) => { if ((e.target as HTMLElement).closest('a, button')) setOpenOn(null); }}>
          <Link href="/astrology">Astrology</Link>
          <Link href="/tarot">Tarot</Link>
          <Link href="/spreads">Spreads</Link>
          <Link href="/ask">Ask a Reader</Link>
          {consultationsOpen && <Link href="/consult">Consult</Link>}
          <Link href="/membership">Membership</Link>
          <Link href="/library">Library</Link>
          <Link href="/faq">FAQ</Link>
          {status === 'loading' ? (
            <span className="nav-auth-pending" aria-label="Checking session" />
          ) : status === 'authenticated' ? (
            <>
              <Link href="/dashboard" className="nav-avatar" aria-label="Your dashboard" title="Your dashboard">
                <UserIcon />
              </Link>
              <button
                className="btn btn-ghost nav-logout"
                onClick={() => { signOut(); router.replace('/'); }}
              >
                Logout
              </button>
            </>
          ) : (
            <Link href="/login" className="nav-cta">Sign in</Link>
          )}
        </div>
      </nav>
    </div>
  );
}

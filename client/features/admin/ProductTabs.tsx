'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [{ href: '/admin/membership', label: 'Membership' }, { href: '/admin/promotions', label: 'Promotions' }];

/** The two pages under Products in the admin menu. */
export default function ProductTabs() {
  const pathname = usePathname();
  return (
    <nav className="row row--wrap mb-20" aria-label="Products">
      {TABS.map(({ href, label }) => (
        <Link key={href} href={href} className={`tab-btn${pathname === href ? ' is-active' : ''}`} aria-current={pathname === href ? 'page' : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  );
}

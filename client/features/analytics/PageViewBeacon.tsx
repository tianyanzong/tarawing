'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { api } from '@/lib/api';

// The referrer is only meaningful for the first page of a visit.
let firstView = true;

/** Tells the server which page was opened. Failing to do so is never shown. */
export default function PageViewBeacon() {
  const pathname = usePathname();
  const counted = useRef('');

  useEffect(() => {
    if (counted.current === pathname) return;
    counted.current = pathname;
    const referrer = firstView ? document.referrer : '';
    firstView = false;
    api.post('/api/track', { path: pathname, ...(referrer ? { referrer } : {}) }).catch(() => undefined);
  }, [pathname]);

  return null;
}

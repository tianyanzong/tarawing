'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { LEVEL_NAME } from '@/lib/labels';
import type { MembershipStatus } from '@/lib/types';

/** The dashboard's one line about the account's membership level. */
export default function MembershipBadge() {
  const [status, setStatus] = useState<MembershipStatus | null>(null);
  useEffect(() => {
    api.get<MembershipStatus>('/api/membership').then(setStatus).catch(() => setStatus(null));
  }, []);
  if (!status) return null;
  return (
    <p className="form-note" style={{ marginBottom: 20 }}>
      Membership: <strong>{LEVEL_NAME[status.level]}</strong>
      {status.endsAt && ` until ${new Date(status.endsAt).toLocaleDateString()}`}
      {' · '}<Link href="/membership" className="text-link">{status.level === 'normal' ? 'See the levels' : 'Manage'}</Link>
    </p>
  );
}

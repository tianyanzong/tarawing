'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { LEVEL_NAME } from '@/lib/labels';
import type { MembershipStatus } from '@/lib/types';
import { renewalPrompt } from './renewal';

/** The dashboard's one line about the account's membership level. */
export default function MembershipBadge() {
  const [status, setStatus] = useState<MembershipStatus | null>(null);
  useEffect(() => {
    api.get<MembershipStatus>('/api/membership').then(setStatus).catch(() => setStatus(null));
  }, []);
  if (!status) return null;
  const renewal = renewalPrompt(status);
  return (
    <>
    <p className="form-note" style={{ marginBottom: renewal ? 8 : 20 }}>
      Membership: <strong>{LEVEL_NAME[status.level]}</strong>
      {status.endsAt && ` until ${new Date(status.endsAt).toLocaleDateString()}`}
      {' · '}<Link href="/membership" className="text-link">{status.level === 'normal' ? 'See the levels' : 'Manage'}</Link>
    </p>
    {renewal && (
      <p className="form-note" role="status" data-testid="renewal-prompt" style={{ marginBottom: 20 }}>
        {renewal.trial
          ? `Your free trial ends in ${renewal.daysLeft} day${renewal.daysLeft === 1 ? '' : 's'}. `
          : `Your membership ends in ${renewal.daysLeft} day${renewal.daysLeft === 1 ? '' : 's'}. `}
        <Link href="/membership" className="btn btn-primary btn-compact">{renewal.trial ? 'Choose a plan' : 'Renew'}</Link>
      </p>
    )}
    </>
  );
}

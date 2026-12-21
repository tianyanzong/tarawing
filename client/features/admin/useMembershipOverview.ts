'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { MembershipNumbers } from '@/lib/types';
import { refusalText } from './useMembershipSettings';

export function useMembershipOverview() {
  const [overview, setOverview] = useState<MembershipNumbers | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.get<MembershipNumbers>('/api/admin/membership/overview', true)
      .then(setOverview)
      .catch((e) => setError(refusalText(e, 'Could not load the membership numbers.')));
  }, []);

  return { overview, error };
}

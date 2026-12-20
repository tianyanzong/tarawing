'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { PricingResponse } from '@/lib/types';

/** The membership offer for anyone, and the signed-in customer's own prices. */
export function usePricingOffer(signedIn: boolean | null) {
  const [pricing, setPricing] = useState<PricingResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Asked again once the account is known, so a member sees their own prices.
    if (signedIn === null) return;
    let current = true;
    api.get<PricingResponse>('/api/pricing')
      .then((next) => { if (current) { setPricing(next); setError(null); } })
      .catch(() => { if (current) setError('Could not load the prices.'); });
    return () => { current = false; };
  }, [signedIn]);

  return { pricing, error };
}

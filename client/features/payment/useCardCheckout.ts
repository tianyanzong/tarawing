'use client';

import { useCallback, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { PricingResponse } from '@/lib/types';

/**
 * Paying an order by card: the server makes a Stripe page for the order and the
 * browser goes there. The card is never typed on this site, and the order is
 * paid only when Stripe tells the server so.
 */
export function useCardCheckout() {
  const [available, setAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Asked when a payment dialog opens, so a switched-off Stripe is not offered. */
  const check = useCallback(async () => {
    setError(null);
    try {
      setAvailable(Boolean((await api.get<PricingResponse>('/api/pricing')).cardPayments));
    } catch {
      setAvailable(false);
    }
  }, []);

  /** Answers false when the page could not be opened. */
  const pay = useCallback(async (orderId: string) => {
    setBusy(true); setError(null);
    try {
      const { url } = await api.post<{ url: string }>(`/api/orders/${orderId}/checkout`);
      window.location.assign(url);
      return true;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not open the card payment page.');
      setBusy(false);
      return false;
    }
  }, []);

  return { available, busy, error, check, pay };
}

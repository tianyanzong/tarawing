'use client';

import { useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { NewOrder, OrderOffer, OrderOffers } from '@/lib/types';

/**
 * The discount code of an order that is not paid yet. The server decides which codes fit and
 * what the order then costs; `onPriced` gets the order as it is after each change.
 */
export function useOrderCode(onPriced: (order: NewOrder) => void) {
  const [offers, setOffers] = useState<OrderOffer[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** The codes to choose from. Paying works without them, so a failure stays quiet. */
  async function load(orderId: string) {
    try {
      const view = await api.get<OrderOffers>(`/api/orders/${orderId}/offers`);
      setOffers(view.offers);
      onPriced(view.order);
    } catch {
      setOffers([]);
    }
  }

  /** Starts afresh for another order. */
  function reset() {
    setOffers([]); setError(null);
  }

  async function change(orderId: string, request: () => Promise<NewOrder>) {
    setBusy(true); setError(null);
    try {
      onPriced(await request());
      await load(orderId);
      return true;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not change the discount code.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  const apply = (orderId: string, code: string) => change(orderId, () => api.put<NewOrder>(`/api/orders/${orderId}/code`, { code }));
  const remove = (orderId: string) => change(orderId, () => api.del<NewOrder>(`/api/orders/${orderId}/code`));

  return { offers, busy, error, load, reset, apply, remove };
}

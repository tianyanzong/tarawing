'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { CursorPage, CustomerOrder, RefundHint, RefundRequest } from '@/lib/types';

const problemOf = (e: unknown, otherwise: string) => (e instanceof ApiError ? e.message : otherwise);

/** The signed-in customer's orders, a page at a time, and what they ask about refunds. */
export function useOrders() {
  const [orders, setOrders] = useState<CustomerOrder[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback((cursor?: string) => api
    .get<CursorPage<CustomerOrder>>(`/api/orders${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`)
    .then((page) => {
      setOrders((current) => (cursor ? [...(current || []), ...page.items] : page.items));
      setNextCursor(page.nextCursor);
      setError(null);
    })
    .catch((e) => setError(problemOf(e, 'Could not load your orders.'))), []);

  useEffect(() => { load(); }, [load]);

  const setRequest = (id: string, refundRequest: RefundRequest | null) => setOrders(
    (current) => current?.map((order) => (order.id === id ? { ...order, refundRequest } : order)) ?? null,
  );

  /** Whether the order fits the refund rule now. */
  const hintFor = async (id: string) => (await api.get<{ refundHint?: RefundHint }>(`/api/orders/${id}`)).refundHint ?? null;

  /** Sends the request; gives where to find help when the reason calls for it. */
  async function askRefund(id: string, reason: string) {
    const { request, support } = await api.post<{ request: RefundRequest; support: string | null }>(
      `/api/orders/${id}/refund-request`, reason.trim() ? { reason: reason.trim() } : {},
    );
    setRequest(id, request);
    return support;
  }

  async function withdraw(id: string) {
    setBusyId(id);
    setError(null);
    try {
      await api.del(`/api/orders/${id}/refund-request`);
      setRequest(id, null);
    } catch (e) {
      // An admin may have answered meanwhile: show what became of it.
      await load();
      setError(problemOf(e, 'Could not withdraw the request.'));
    } finally {
      setBusyId(null);
    }
  }

  return { orders, error, busyId, more: nextCursor ? () => load(nextCursor) : null, hintFor, askRefund, withdraw };
}

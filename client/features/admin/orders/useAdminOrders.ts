'use client';

import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { money, orderReference } from '@/lib/labels';
import type { CursorPage, Order } from '@/lib/types';

const refundQuestion = (order: Order) => (order.channel === 'stripe'
  ? `Refund ${money(order.amountCents)} for ${orderReference(order.id)}? Stripe sends the money back now: it goes back to the customer's card. This cannot be undone.`
  : `Mark ${orderReference(order.id)} (${money(order.amountCents)}) as refunded? No money moves by itself, so return the payment to the customer yourself. This cannot be undone.`);

/** The orders an admin sees: a page at a time by status, search and removal, and what can be done to one. */
export function useAdminOrders(initialStatus: string) {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState(initialStatus);
  const [removed, setRemoved] = useState(false);
  const [q, setQ] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function fetchOrders(cursor?: string, nextStatus = status, nextRemoved = removed) {
    const params = new URLSearchParams();
    if (nextStatus) params.set('status', nextStatus);
    if (nextRemoved) params.set('removed', 'true');
    if (q.trim()) params.set('q', q.trim());
    if (cursor) params.set('cursor', cursor);
    const query = params.toString();
    return api.get<CursorPage<Order>>(`/api/admin/orders${query ? `?${query}` : ''}`, true)
      .then((page) => {
        setOrders((current) => cursor ? [...(current || []), ...page.items] : page.items);
        setNextCursor(page.nextCursor);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load orders.'))
      .finally(() => setLoading(false));
  }

  function load(...wanted: Parameters<typeof fetchOrders>) {
    setLoading(true);
    setError(null);
    return fetchOrders(...wanted);
  }
  useEffect(() => { fetchOrders(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function act(id: string, request: () => Promise<unknown>) {
    setBusyId(id);
    setError(null);
    try {
      await request();
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not update this order.');
    } finally {
      setBusyId(null);
    }
  }

  const post = (id: string, action: string, body: object = {}) => act(
    id, () => api.post(`/api/admin/orders/${id}/${action}`, body, true),
  );

  function verify(order: Order) {
    const question = `Have you received ${money(order.amountCents)} for ${orderReference(order.id)}?`;
    if (confirm(question)) post(order.id, 'verify-payment');
  }

  function reject(order: Order) {
    const reason = prompt(`Reject ${orderReference(order.id)}. Reason shown to the customer (optional):`, '');
    if (reason !== null) post(order.id, 'reject-payment', { reason: reason.trim() });
  }

  function refund(order: Order) {
    if (confirm(refundQuestion(order))) post(order.id, 'refund');
  }

  function declineRefund(order: Order) {
    const reason = prompt(`Decline the refund of ${orderReference(order.id)}. Reason shown to the customer:`, '');
    if (reason === null) return;
    if (reason.trim()) post(order.id, 'decline-refund', { reason: reason.trim() });
    else setError('Write a reason: the customer sees it.');
  }

  function remove(order: Order) {
    if (confirm(`Remove order ${orderReference(order.id)} from the list? It can be restored.`)) {
      act(order.id, () => api.del(`/api/admin/orders/${order.id}`, true));
    }
  }

  return {
    orders,
    loading,
    busyId,
    error,
    status,
    removed,
    q,
    setQ,
    search: () => load(),
    more: nextCursor ? () => load(nextCursor) : null,
    changeStatus(next: string) {
      setStatus(next);
      load(undefined, next);
    },
    changeRemoved(next: boolean) {
      setRemoved(next);
      setOrders(null);
      load(undefined, status, next);
    },
    verify,
    reject,
    refund,
    declineRefund,
    remove,
    restore: (order: Order) => post(order.id, 'restore'),
  };
}

export type AdminOrders = ReturnType<typeof useAdminOrders>;

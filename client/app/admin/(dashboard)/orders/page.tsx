'use client';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import RefundInfo from '@/features/admin/orders/RefundInfo';
import { api, ApiError } from '@/lib/api';
import { isSubmittedOrder, money, orderReference, orderStatusLabel, productLabel } from '@/lib/labels';
import type { CursorPage, Order } from '@/lib/types';

const STATUSES = ['pending', 'paid', 'failed', 'refunded'];

const refundQuestion = (order: Order) => (order.channel === 'stripe'
  ? `Refund ${money(order.amountCents)} for ${orderReference(order.id)}? Stripe sends the money back now: it goes back to the customer's card. This cannot be undone.`
  : `Mark ${orderReference(order.id)} (${money(order.amountCents)}) as refunded? No money moves by itself, so return the payment to the customer yourself. This cannot be undone.`);

const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleString() : '—');

function AdminOrdersPageContent() {
  const params = useSearchParams();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState(params.get('status') ?? 'to_verify');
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

  return (
    <div>
      <h1 className="page-title">Orders</h1>
      <form
        className="order-filters"
        onSubmit={(event) => { event.preventDefault(); load(); }}
      >
        <select
          aria-label="Status"
          value={status}
          onChange={(e) => { const next = e.target.value; setStatus(next); load(undefined, next); }}
        >
          <option value="to_verify">Awaiting verification</option>
          <option value="refund_requested">Refund requested</option>
          <option value="">All statuses</option>
          {STATUSES.map((value) => <option key={value} value={value}>{orderStatusLabel(value)}</option>)}
        </select>
        <input
          aria-label="Search orders"
          placeholder="Email, order or payment reference"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button className="btn btn-ghost btn-compact" type="submit" disabled={loading}>Search</button>
        <label className="filter-check">
          <input
            type="checkbox"
            checked={removed}
            onChange={(e) => { const next = e.target.checked; setRemoved(next); setOrders(null); load(undefined, status, next); }}
          />
          Show removed orders
        </label>
      </form>
      {error && <p className="form-error">{error}</p>}
      <div className="table-scroll">
        <table className="data-table data-table--cards">
          <thead><tr><th>Order</th><th>User</th><th>Amount</th><th>Payment</th><th>Status</th><th>Submitted</th><th></th></tr></thead>
          <tbody>
            {orders?.map((o) => (
              <tr key={o.id}>
                <td data-label="Order">
                  <strong>{orderReference(o.id)}</strong>
                  <div className="form-note">{productLabel(o.productCode)}</div>
                  {o.readingId && <Link href={`/admin/readings?id=${o.readingId}`} className="form-note">Open reading</Link>}
                </td>
                <td data-label="User">{o.userEmail || o.userId}</td>
                <td data-label="Amount">{money(o.amountCents)} {o.currency}</td>
                <td data-label="Payment">
                  {o.paymentMethodName || '—'}
                  {o.paymentReference && <div className="form-note">Ref. {o.paymentReference}</div>}
                </td>
                <td data-label="Status">
                  <span className={`tag ${o.status === 'paid' ? 'tag--gold' : ''}`}>{orderStatusLabel(o.status)}</span>
                  {o.reviewNote && <div className="form-note">{o.reviewNote}</div>}
                  <RefundInfo order={o} />
                </td>
                <td data-label="Submitted">
                  {when(o.submittedAt)}
                  <div className="form-note">Created {when(o.createdAt)}</div>
                </td>
                <td>
                  {removed ? (
                    <div className="table-actions">
                      <button className="btn btn-ghost btn-compact" onClick={() => post(o.id, 'restore')} disabled={busyId === o.id}>
                        Restore
                      </button>
                    </div>
                  ) : isSubmittedOrder(o.status) ? (
                    <div className="table-actions">
                      <button className="btn btn-primary btn-compact" onClick={() => verify(o)} disabled={busyId === o.id}>
                        Verify payment
                      </button>
                      <button className="btn btn-ghost btn-compact" onClick={() => reject(o)} disabled={busyId === o.id}>
                        Reject payment
                      </button>
                    </div>
                  ) : (
                    <div className="table-actions">
                      {o.status === 'paid' && (
                        <button className="btn btn-ghost btn-compact" onClick={() => refund(o)} disabled={busyId === o.id}>
                          Refund
                        </button>
                      )}
                      {o.refundRequest?.status === 'open' ? (
                        <button className="btn btn-ghost btn-compact" onClick={() => declineRefund(o)} disabled={busyId === o.id}>Decline refund</button>
                      ) : (
                        <button className="btn btn-ghost btn-compact" onClick={() => remove(o)} disabled={busyId === o.id}>Remove</button>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {orders && orders.length === 0 && (
              <tr><td colSpan={7} className="form-note">{removed ? 'No removed orders.' : 'No orders match this filter.'}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {nextCursor && (
        <button className="btn btn-ghost mt-16" onClick={() => load(nextCursor)} disabled={loading}>
          {loading ? 'Loading…' : 'Load more orders'}
        </button>
      )}
    </div>
  );
}

export default function AdminOrdersPage() {
  return (
    <Suspense fallback={<p className="form-note">Loading orders...</p>}>
      <AdminOrdersPageContent />
    </Suspense>
  );
}

'use client';

import { useState } from 'react';
import Link from 'next/link';
import { customerOrderStatusLabel, money, orderReference, productLabel } from '@/lib/labels';
import type { CustomerOrder } from '@/lib/types';
import RefundDialog from './RefundDialog';
import { useOrders } from './useOrders';

const day = (iso: string) => new Date(iso).toLocaleDateString();

function RefundState({ order }: { order: CustomerOrder }) {
  const request = order.refundRequest;
  if (request?.status === 'open') return <div className="form-note">Refund requested {day(request.createdAt)}</div>;
  if (request?.status !== 'declined' || order.status !== 'paid') return null;
  return (
    <div className="form-note pre-line">
      Refund declined: {request.reply}{' '}
      <Link href="/faq" className="accent">Contact support</Link> if you think this is wrong.
    </div>
  );
}

/** Everything the customer has ordered, and where they ask for a refund. */
export default function OrderList() {
  const { orders, error, busyId, more, hintFor, askRefund, withdraw } = useOrders();
  const [asking, setAsking] = useState<CustomerOrder | null>(null);

  return (
    <>
      {error && <p className="form-error">{error}</p>}
      {!orders && !error && <p className="form-note">Loading your orders...</p>}
      {orders?.length === 0 && <p className="form-note">No orders yet.</p>}
      {!!orders?.length && (
        <div className="table-scroll">
          <table className="data-table data-table--cards">
            <thead><tr><th>Order</th><th>Amount</th><th>Date</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order.id}>
                  <td data-label="Order">
                    <strong>{orderReference(order.id)}</strong>
                    <div className="form-note">{productLabel(order.productCode)}</div>
                  </td>
                  <td data-label="Amount">{money(order.amountCents)} {order.currency}{order.promoCode && <div className="form-note">Code {order.promoCode}</div>}</td>
                  <td data-label="Date">{day(order.paidAt || order.createdAt)}</td>
                  <td data-label="Status">
                    <span className={`tag ${order.status === 'paid' ? 'tag--gold' : ''}`}>{customerOrderStatusLabel(order.status)}</span>
                    <RefundState order={order} />
                  </td>
                  <td>
                    <div className="table-actions">
                      {order.status === 'paid' && order.amountCents > 0 && !order.refundRequest && (
                        <button className="btn btn-ghost btn-compact" onClick={() => setAsking(order)}>Ask for a refund</button>
                      )}
                      {order.refundRequest?.status === 'open' && (
                        <button className="btn btn-ghost btn-compact" onClick={() => withdraw(order.id)} disabled={busyId === order.id}>
                          Withdraw request
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {more && <button className="btn btn-ghost mt-16" onClick={more}>Load more orders</button>}
      {asking && <RefundDialog order={asking} hintFor={hintFor} onSend={askRefund} onClose={() => setAsking(null)} />}
    </>
  );
}

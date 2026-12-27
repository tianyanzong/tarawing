import Link from 'next/link';
import { isSubmittedOrder, money, orderReference, orderStatusLabel, productLabel } from '@/lib/labels';
import type { Order } from '@/lib/types';
import RefundInfo from './RefundInfo';
import type { AdminOrders } from './useAdminOrders';

const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleString() : '—');

function OrderActions({ order, list }: { order: Order; list: AdminOrders }) {
  const button = (label: string, action: (order: Order) => void, look = 'btn-ghost') => (
    <button className={`btn ${look} btn-compact`} onClick={() => action(order)} disabled={list.busyId === order.id}>{label}</button>
  );
  if (list.removed) return <div className="table-actions">{button('Restore', list.restore)}</div>;
  if (isSubmittedOrder(order.status)) {
    return (
      <div className="table-actions">
        {button('Verify payment', list.verify, 'btn-primary')}
        {button('Reject payment', list.reject)}
      </div>
    );
  }
  return (
    <div className="table-actions">
      {order.status === 'paid' && button('Refund', list.refund)}
      {order.refundRequest?.status === 'open' ? button('Decline refund', list.declineRefund) : button('Remove', list.remove)}
    </div>
  );
}

export default function OrderRow({ order, list }: { order: Order; list: AdminOrders }) {
  return (
    <tr>
      <td data-label="Order">
        <strong>{orderReference(order.id)}</strong>
        <div className="form-note">{productLabel(order.productCode)}</div>
        {order.readingId && <Link href={`/admin/readings?id=${order.readingId}`} className="form-note">Open reading</Link>}
      </td>
      <td data-label="User">{order.userEmail || order.userId}</td>
      <td data-label="Amount">{money(order.amountCents)} {order.currency}{order.promoCode && <div className="form-note">Code {order.promoCode}</div>}</td>
      <td data-label="Payment">
        {order.paymentMethodName || '—'}
        {order.testPayment && <div className="form-note">Test card, no real money</div>}
        {order.paymentReference && <div className="form-note">Ref. {order.paymentReference}</div>}
      </td>
      <td data-label="Status">
        <span className={`tag ${order.status === 'paid' ? 'tag--gold' : ''}`}>{orderStatusLabel(order.status)}</span>
        {order.reviewNote && <div className="form-note">{order.reviewNote}</div>}
        <RefundInfo order={order} />
      </td>
      <td data-label="Submitted">
        {when(order.submittedAt)}
        <div className="form-note">Created {when(order.createdAt)}</div>
      </td>
      <td><OrderActions order={order} list={list} /></td>
    </tr>
  );
}

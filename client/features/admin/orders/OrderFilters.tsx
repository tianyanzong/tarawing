import { orderStatusLabel } from '@/lib/labels';
import type { AdminOrders } from './useAdminOrders';

const STATUSES = ['pending', 'paid', 'failed', 'refunded'];

export default function OrderFilters({ list }: { list: AdminOrders }) {
  return (
    <form
      className="order-filters"
      onSubmit={(event) => { event.preventDefault(); list.search(); }}
    >
      <select aria-label="Status" value={list.status} onChange={(e) => list.changeStatus(e.target.value)}>
        <option value="to_verify">Awaiting verification</option>
        <option value="refund_requested">Refund requested</option>
        <option value="">All statuses</option>
        {STATUSES.map((value) => <option key={value} value={value}>{orderStatusLabel(value)}</option>)}
      </select>
      <input
        aria-label="Search orders"
        placeholder="Email, order or payment reference"
        value={list.q}
        onChange={(e) => list.setQ(e.target.value)}
      />
      <button className="btn btn-ghost btn-compact" type="submit" disabled={list.loading}>Search</button>
      <label className="filter-check">
        <input type="checkbox" checked={list.removed} onChange={(e) => list.changeRemoved(e.target.checked)} />
        Show removed orders
      </label>
    </form>
  );
}

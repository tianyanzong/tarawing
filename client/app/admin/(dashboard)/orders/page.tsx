'use client';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import OrderFilters from '@/features/admin/orders/OrderFilters';
import OrderRow from '@/features/admin/orders/OrderRow';
import { useAdminOrders } from '@/features/admin/orders/useAdminOrders';

function AdminOrdersPageContent() {
  const params = useSearchParams();
  const list = useAdminOrders(params.get('status') ?? 'to_verify');

  return (
    <div>
      <h1 className="page-title">Orders</h1>
      <OrderFilters list={list} />
      {list.error && <p className="form-error">{list.error}</p>}
      <div className="table-scroll">
        <table className="data-table data-table--cards">
          <thead><tr><th>Order</th><th>User</th><th>Amount</th><th>Payment</th><th>Status</th><th>Submitted</th><th></th></tr></thead>
          <tbody>
            {list.orders?.map((order) => <OrderRow key={order.id} order={order} list={list} />)}
            {list.orders && list.orders.length === 0 && (
              <tr><td colSpan={7} className="form-note">{list.removed ? 'No removed orders.' : 'No orders match this filter.'}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {list.more && (
        <button className="btn btn-ghost mt-16" onClick={list.more} disabled={list.loading}>
          {list.loading ? 'Loading…' : 'Load more orders'}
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

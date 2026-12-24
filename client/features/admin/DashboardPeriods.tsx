import type { DashboardPeriods } from '@/lib/types';

const ROWS: { key: keyof DashboardPeriods; label: string }[] = [
  { key: 'last24Hours', label: 'Last 24 hours' },
  { key: 'last7Days', label: 'Last 7 days' },
  { key: 'last30Days', label: 'Last 30 days' },
];

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** What is new in each window, so a quiet day reads differently from a busy week. */
export default function DashboardPeriodsTable({ periods }: { periods: DashboardPeriods }) {
  const withRevenue = periods.last24Hours.revenueCents !== undefined;
  return (
    <section aria-label="Recent activity">
      <h2 className="section-title">Recent activity</h2>
      <table className="data-table data-table--cards mb-34">
        <thead><tr><th>Period</th><th>New accounts</th><th>Readings</th><th>Paid orders</th>{withRevenue && <th>Revenue</th>}</tr></thead>
        <tbody>
          {ROWS.map(({ key, label }) => (
            <tr key={key}>
              <td data-label="Period">{label}</td>
              <td data-label="New accounts">{periods[key].users}</td>
              <td data-label="Readings">{periods[key].readings}</td>
              <td data-label="Paid orders">{periods[key].paidOrders}</td>
              {withRevenue && <td data-label="Revenue">{money(periods[key].revenueCents ?? 0)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

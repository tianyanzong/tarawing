'use client';
import { useMembershipOverview } from './useMembershipOverview';
import { money } from '@/lib/labels';

/** Who the members are and what was sold in the last 30 days. */
export default function MembershipOverview() {
  const { overview, error } = useMembershipOverview();
  if (error) return <p className="form-error">{error}</p>;
  if (!overview) return <p className="form-note">Loading the numbers…</p>;

  const cards = [
    { label: 'Advanced members', value: overview.members.advanced },
    { label: 'VIP members', value: overview.members.vip },
    { label: 'Trials running', value: overview.activeTrials },
    { label: 'Trials started, 30 days', value: overview.trialsStarted30Days },
    { label: 'Bought after a trial, all time', value: overview.trialBuyers },
  ];
  const sales = [
    { label: 'Memberships', ...overview.last30Days.membership },
    { label: 'Detailed reports', ...overview.last30Days.detail },
    { label: 'Deep Insights', ...overview.last30Days.deepInsights },
    { label: 'Consultations', ...overview.last30Days.consultation },
  ];

  return (
    <section style={{ marginBottom: 24 }}>
      <div className="stat-grid">
        {cards.map((card) => (
          <div className="panel" key={card.label}>
            <div className="form-note">{card.label}</div>
            <div style={{ fontFamily: 'var(--serif)', fontSize: 30, color: 'var(--gold-bright)', marginTop: 8 }}>{card.value}</div>
          </div>
        ))}
      </div>
      <h2 style={{ fontSize: 18, marginBottom: 12 }}>Paid in the last 30 days</h2>
      <div className="table-scroll">
        <table className="data-table">
          <thead><tr><th>Product</th><th>Orders</th><th>Amount</th></tr></thead>
          <tbody>
            {sales.map((row) => (
              <tr key={row.label}><td>{row.label}</td><td>{row.orders}</td><td>{money(row.cents)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2 style={{ fontSize: 18, margin: '24px 0 12px' }}>Latest trials</h2>
      <div className="table-scroll">
        <table className="data-table data-table--cards">
          <thead><tr><th>Account</th><th>Started</th><th>Ends</th><th>Status</th></tr></thead>
          <tbody>
            {overview.recentTrials.map((trial) => (
              <tr key={trial.id}>
                <td data-label="Account">{trial.name} · {trial.email}</td>
                <td data-label="Started">{new Date(trial.startsAt).toLocaleDateString()}</td>
                <td data-label="Ends">{new Date(trial.endsAt).toLocaleDateString()}</td>
                <td data-label="Status">{trial.bought ? 'Bought' : trial.running ? 'Running' : 'Ended, not bought'}</td>
              </tr>
            ))}
            {overview.recentTrials.length === 0 && <tr><td colSpan={4}>No trials yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}

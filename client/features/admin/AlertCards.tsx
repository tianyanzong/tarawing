import Link from 'next/link';
import type { DashboardAlerts } from '@/lib/types';

/** What went wrong lately; each links to where it can be looked at. */
export default function AlertCards({ alerts }: { alerts: DashboardAlerts }) {
  const cards = [
    { label: 'AI reports failed', value: alerts.aiFailures, href: '/admin/monitor', note: 'Last 7 days' },
    { label: 'Emails not sent', value: alerts.emailFailures, href: '/admin/monitor', note: 'Last 7 days' },
    { label: 'Payments to check', value: alerts.paymentProblems, href: '/admin/monitor', note: 'Last 7 days' },
    {
      label: 'Consultations overdue', value: alerts.consultationsOverdue, href: '/admin/consultations',
      note: `Waiting more than ${alerts.overdueHours} hours`,
    },
  ];
  return (
    <section aria-label="Alerts">
      <h2 style={{ fontSize: 19, marginBottom: 14 }}>Alerts</h2>
      <div className="stat-grid">
        {cards.map((card) => (
          <Link key={card.label} href={card.href} className="panel" data-alert={card.value > 0 ? 'on' : 'off'}>
            <div className="form-note">{card.label}</div>
            <div className="stat-value" style={card.value > 0 ? { color: 'var(--wine)' } : undefined}>{card.value}</div>
            <div className="form-note">{card.value > 0 ? card.note : 'All clear'}</div>
          </Link>
        ))}
      </div>
    </section>
  );
}

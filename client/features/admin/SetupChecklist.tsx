import Link from 'next/link';
import type { DashboardSetup } from '@/lib/types';

interface Item {
  label: string;
  ok: boolean;
  detail: string;
  href: string;
}

/** The things to set before taking money, as ready or not set, each linking to where it is set. */
export default function SetupChecklist({ setup }: { setup: DashboardSetup }) {
  const items: Item[] = [
    {
      label: 'Payment methods', ok: setup.paymentMethods > 0, href: '/admin/settings',
      detail: setup.paymentMethods > 0 ? `${setup.paymentMethods} on` : 'None switched on',
    },
    {
      label: 'Card payments (Stripe)', ok: setup.stripe.ready, href: '/admin/stripe',
      detail: setup.stripe.ready ? `On, ${setup.stripe.mode} mode` : 'Off or keys missing',
    },
    {
      label: 'Email (SMTP)', ok: setup.email, href: '/admin/settings',
      detail: setup.email ? 'On' : 'Off or incomplete',
    },
    {
      label: 'AI provider', ok: setup.aiProviders > 0, href: '/admin/settings',
      detail: setup.aiProviders > 0 ? `${setup.aiProviders} with a key` : 'None with a key',
    },
    {
      label: 'Consultations', ok: setup.consultationsOpen, href: '/admin/consultations',
      detail: setup.consultationsOpen ? 'Open to customers' : 'Closed',
    },
  ];
  const missing = items.filter((item) => !item.ok).length;
  return (
    <section aria-label="Set-up checklist">
      <h2 style={{ fontSize: 19, marginBottom: 6 }}>Set-up checklist</h2>
      <p className="form-note" style={{ marginBottom: 14 }}>
        {missing === 0 ? 'Everything listed is set.' : `${missing} still to set before taking money.`}
      </p>
      <div className="stat-grid">
        {items.map((item) => (
          <Link key={item.label} href={item.href} className="panel">
            <div className="form-note">{item.label}</div>
            <div style={{ marginTop: 8 }}>{item.ok ? 'Ready' : 'Not set'}</div>
            <div className="form-note">{item.detail}</div>
          </Link>
        ))}
      </div>
    </section>
  );
}

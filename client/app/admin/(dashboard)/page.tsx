'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import AlertCards from '@/features/admin/AlertCards';
import DashboardPeriodsTable from '@/features/admin/DashboardPeriods';
import SetupChecklist from '@/features/admin/SetupChecklist';
import TrendChart from '@/features/admin/TrendChart';
import WaitingCards, { type Waiting } from '@/features/admin/WaitingCards';
import { api, ApiError } from '@/lib/api';
import type { DashboardAlerts, DashboardPeriods, DashboardSetup, DashboardTrendDay } from '@/lib/types';

interface Stats {
  totalUsers: number;
  totalReadings: number;
  paidOrders: number;
  revenueCents: number;
  readingsByType: { type: string; c: number }[];
  waiting?: Waiting;
  periods?: DashboardPeriods;
  alerts?: DashboardAlerts;
  trend?: DashboardTrendDay[];
  members?: { advanced: number; vip: number; activeTrials: number };
}

export default function AdminOverviewPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [setup, setSetup] = useState<DashboardSetup | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.get<Stats>('/api/admin/stats', true).then(setStats).catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load stats.'));
    // Only admins with the settings permission may see the checklist; for the rest it stays out.
    api.get<DashboardSetup>('/api/admin/setup', true).then(setSetup).catch(() => setSetup(null));
  }, []);

  if (error) return <p className="form-error">{error}</p>;
  if (!stats) return <p className="form-note">Loading…</p>;

  const cards = [
    { label: 'Users', value: stats.totalUsers },
    { label: 'Readings drawn', value: stats.totalReadings },
    { label: 'Paid orders', value: stats.paidOrders },
    { label: 'Revenue', value: `$${(stats.revenueCents / 100).toFixed(2)}` },
  ];
  const members = stats.members && [
    { label: 'Advanced members', value: stats.members.advanced },
    { label: 'VIP members', value: stats.members.vip },
    { label: 'Trials running', value: stats.members.activeTrials },
  ];

  return (
    <div>
      <h1 style={{ fontSize: 28, marginBottom: 24 }}>Overview</h1>
      {stats.waiting && <WaitingCards waiting={stats.waiting} />}
      {stats.alerts && <AlertCards alerts={stats.alerts} />}
      {stats.periods && <DashboardPeriodsTable periods={stats.periods} />}
      {stats.trend && <TrendChart trend={stats.trend} />}
      <div className="stat-grid">
        {cards.map((c) => (
          <div className="panel" key={c.label}>
            <div className="form-note">{c.label}</div>
            <div style={{ fontFamily: 'var(--serif)', fontSize: 30, color: 'var(--gold-bright)', marginTop: 8 }}>{c.value}</div>
          </div>
        ))}
      </div>
      {members && (
        <section aria-label="Members">
          <h2 style={{ fontSize: 19, marginBottom: 14 }}>Members</h2>
          <div className="stat-grid">
            {members.map((m) => (
              <Link key={m.label} href="/admin/membership" className="panel">
                <div className="form-note">{m.label}</div>
                <div className="stat-value">{m.value}</div>
              </Link>
            ))}
          </div>
        </section>
      )}
      {setup && <SetupChecklist setup={setup} />}
      <h2 style={{ fontSize: 19, margin: '34px 0 14px' }}>Readings by tool</h2>
      <table className="data-table">
        <thead><tr><th>Type</th><th>Count</th></tr></thead>
        <tbody>
          {stats.readingsByType.map((r) => (
            <tr key={r.type}><td>{r.type.replace(/_/g, ' ')}</td><td>{r.c}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

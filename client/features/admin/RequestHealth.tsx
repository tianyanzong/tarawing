'use client';
import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { RequestStats } from '@/lib/types';

const PERIODS = [[1, 'Last 24 hours'], [7, 'Last 7 days'], [30, 'Last 30 days']] as const;

const share = (part: number, whole: number) => (whole ? `${((part / whole) * 100).toFixed(1)}%` : '0%');
const seconds = (ms: number) => `${(ms / 1000).toFixed(ms < 1000 ? 2 : 1)} s`;

/** How the server answered: errors, slow answers, and the routes they came from. */
export default function RequestHealth() {
  const [days, setDays] = useState<number>(1);
  const [stats, setStats] = useState<RequestStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    api.get<RequestStats>(`/api/admin/request-stats?days=${days}`, true)
      .then((found) => { if (current) { setStats(found); setError(null); } })
      .catch((e) => { if (current) setError(e instanceof ApiError ? e.message : 'Could not load the request counts.'); });
    return () => { current = false; };
  }, [days]);

  const cards = stats && [
    { label: 'Requests', value: stats.total.requests, note: 'Health checks left out' },
    { label: 'Server errors', value: stats.total.errors, note: `${share(stats.total.errors, stats.total.requests)} of requests` },
    {
      label: `Slower than ${stats.slowMs / 1000} seconds`, value: stats.total.slow,
      note: `${share(stats.total.slow, stats.total.requests)} of requests`,
    },
  ];

  return (
    <section aria-label="Requests" className="mb-30">
      <div className="order-filters">
        <h2 className="section-title mb-0">Requests</h2>
        <select aria-label="Period" value={days} onChange={(e) => setDays(Number(e.target.value))}>
          {PERIODS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      {error && <p className="form-error">{error}</p>}
      {cards && (
        <div className="stat-grid">
          {cards.map((card) => (
            <div className="panel" key={card.label}>
              <div className="form-note">{card.label}</div>
              <div className="stat-value">{card.value}</div>
              <div className="form-note">{card.note}</div>
            </div>
          ))}
        </div>
      )}
      {stats && stats.routes.length > 0 && (
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Route</th><th>Requests</th><th>Errors</th><th>Slow</th><th>Average</th><th>Slowest</th></tr></thead>
            <tbody>
              {stats.routes.map((row) => (
                <tr key={row.route}>
                  <td>{row.route}</td>
                  <td>{row.requests}</td>
                  <td>{row.errors}</td>
                  <td>{row.slow}</td>
                  <td>{seconds(row.averageMs)}</td>
                  <td>{seconds(row.slowestMs)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {stats && stats.routes.length === 0 && <p className="form-note">No errors and nothing slow.</p>}
    </section>
  );
}

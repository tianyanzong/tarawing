'use client';

import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { VisitorRecent, VisitorSummary } from '@/lib/types';

const RANGES = [7, 30, 90, 365];

export default function VisitorsPage() {
  const [days, setDays] = useState(30);
  const [summary, setSummary] = useState<VisitorSummary | null>(null);
  const [recent, setRecent] = useState<VisitorRecent | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.get<VisitorRecent>('/api/admin/visitors/recent', true)
      .then(setRecent)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load visitor details.'));
  }, []);

  useEffect(() => {
    let current = true;
    api.get<VisitorSummary>(`/api/admin/visitors/summary?days=${days}`, true)
      .then((result) => { if (current) setSummary(result); })
      .catch((e) => { if (current) setError(e instanceof ApiError ? e.message : 'Could not load visitor statistics.'); });
    return () => { current = false; };
  }, [days]);

  const peak = Math.max(1, ...(summary?.series.map((row) => row.views) ?? []));
  const today = summary?.series.at(-1);
  // Newest first, and quiet days kept so gaps are visible.
  const daily = summary ? [...summary.series].reverse() : [];

  return (
    <div>
      <h1 style={{ fontSize: 28, marginBottom: 8 }}>Visitors</h1>
      <p className="form-note" style={{ marginBottom: 20 }}>
        Page views on the public site. Bots, visitors who ask not to be tracked, and admin pages are left out. No address or
        browser string is kept: a visitor is a one-day code, so a person on three days counts three times.
        Daily totals are kept; individual views are kept for {summary?.rawDays ?? recent?.rawDays ?? 30} days.
      </p>

      {error && <p className="form-error">{error}</p>}

      <div className="order-filters">
        <label htmlFor="visitor-range">Range</label>
        <select id="visitor-range" value={days} onChange={(event) => setDays(Number(event.target.value))}>
          {RANGES.map((range) => <option key={range} value={range}>Last {range} days</option>)}
        </select>
      </div>

      {!summary || summary.days !== days ? <p className="form-note">Loading…</p> : (
        <>
          <div className="stat-grid">
            {[
              { label: 'Views today', value: today?.views ?? 0 },
              { label: `Views, ${summary.days} days`, value: summary.totals.views },
              { label: `Visitors, ${summary.days} days`, value: summary.totals.visitors },
              { label: 'Views while signed in', value: summary.totals.signedInViews },
            ].map((card) => (
              <div className="panel" key={card.label}>
                <div className="form-note">{card.label}</div>
                <div className="stat-value">{card.value}</div>
              </div>
            ))}
          </div>

          <h2 style={{ fontSize: 19, marginBottom: 14 }}>Day by day</h2>
          <div className="table-scroll" style={{ marginBottom: 34 }}>
            <table className="data-table">
              <thead><tr><th>Day</th><th>Views</th><th>Visitors</th><th>Signed in</th></tr></thead>
              <tbody>
                {daily.map((row) => (
                  <tr key={row.day}>
                    <td>{row.day}</td>
                    <td>
                      <span className="visit-bar" style={{ width: `${(row.views / peak) * 160}px` }} />
                      {row.views}
                    </td>
                    <td>{row.visitors}</td>
                    <td>{row.signedInViews}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2 style={{ fontSize: 19, marginBottom: 14 }}>Most viewed pages, {summary.days} days</h2>
          <PagesTable pages={summary.topPages} />
        </>
      )}

      {recent && (
        <>
          <h2 style={{ fontSize: 19, margin: '34px 0 14px' }}>Last {recent.days} days in detail</h2>
          <div className="visit-detail">
            <div>
              <h3 className="form-note">Pages</h3>
              <PagesTable pages={recent.pages} />
            </div>
            <div>
              <h3 className="form-note">Coming from</h3>
              <table className="data-table">
                <thead><tr><th>Site</th><th>Views</th></tr></thead>
                <tbody>
                  {recent.referrers.length === 0 && <tr><td colSpan={2}>No other sites yet.</td></tr>}
                  {recent.referrers.map((row) => <tr key={row.host}><td>{row.host}</td><td>{row.views}</td></tr>)}
                </tbody>
              </table>
              <h3 className="form-note" style={{ marginTop: 20 }}>Devices</h3>
              <table className="data-table">
                <thead><tr><th>Device</th><th>Views</th></tr></thead>
                <tbody>
                  {recent.devices.map((row) => <tr key={row.device}><td>{row.device}</td><td>{row.views}</td></tr>)}
                </tbody>
              </table>
            </div>
          </div>

          <h3 className="form-note" style={{ margin: '24px 0 10px' }}>Latest views ({recent.rows.length})</h3>
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Time</th><th>Page</th><th>From</th><th>Device</th><th>Signed in</th><th>Visitor</th></tr></thead>
              <tbody>
                {recent.rows.map((row, index) => (
                  <tr key={`${row.at}-${index}`}>
                    <td>{new Date(row.at).toLocaleString()}</td>
                    <td>{row.path}</td>
                    <td>{row.referrer || '—'}</td>
                    <td>{row.device}</td>
                    <td>{row.signedIn ? 'Yes' : 'No'}</td>
                    <td>{row.visitor}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function PagesTable({ pages }: { pages: VisitorRecent['pages'] }) {
  return (
    <table className="data-table">
      <thead><tr><th>Page</th><th>Views</th><th>Visitors</th></tr></thead>
      <tbody>
        {pages.length === 0 && <tr><td colSpan={3}>No views yet.</td></tr>}
        {pages.map((page) => <tr key={page.path}><td>{page.path}</td><td>{page.views}</td><td>{page.visitors}</td></tr>)}
      </tbody>
    </table>
  );
}

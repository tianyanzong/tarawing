'use client';

import { useState } from 'react';
import { money } from '@/lib/labels';
import type { ResultRow } from '@/lib/types';
import { usePromotionResults } from './usePromotions';

const AUTOMATIC = { welcome: 'New-customer coupons', referral: 'Invitation rewards', admin: 'Coupons given to customers' } as const;

function Results({ title, rows, revenue }: { title: string; rows: (ResultRow & { label: string })[]; revenue: boolean }) {
  if (rows.length === 0) return null;
  return (
    <div className="table-scroll mb-20">
      <table className="data-table data-table--cards">
        <thead>
          <tr><th>{title}</th><th>Paid orders</th>{revenue && <><th>Received</th><th>Taken off</th></>}<th>Refunded</th></tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              <td data-label={title}>{row.label}</td>
              <td data-label="Paid orders">{row.paidOrders}{row.freeOrders > 0 && <span className="form-note"> and {row.freeOrders} free</span>}</td>
              {revenue && <><td data-label="Received">{money(row.receivedCents ?? 0)}</td><td data-label="Taken off">{money(row.discountCents ?? 0)}</td></>}
              <td data-label="Refunded">{row.refundedOrders}{revenue && row.refundedOrders > 0 && ` (${money(row.refundedCents ?? 0)})`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Which channel and which code brought paid orders. */
export default function PromotionResultsPanel() {
  const [days, setDays] = useState(90);
  const { results, error } = usePromotionResults(days);
  return (
    <div className="panel mb-20">
      <h2 className="panel-title">Results</h2>
      <div className="form-field">
        <label htmlFor="result-days">Paid in</label>
        <select id="result-days" value={days} onChange={(e) => setDays(Number(e.target.value))}>
          <option value={30}>the last 30 days</option>
          <option value={90}>the last 90 days</option>
          <option value={365}>the last year</option>
          <option value={0}>all time</option>
        </select>
      </div>
      {error && <p className="form-error">{error}</p>}
      {results && results.promotions.length === 0 && <p className="form-note">No paid orders with a code in this time.</p>}
      {results && (
        <>
          <Results title="Channel" revenue={results.revenue} rows={results.channels.map((row) => ({ ...row, label: row.channel || 'No channel' }))} />
          <Results title="Promotion" revenue={results.revenue} rows={results.promotions.map((row) => ({ ...row, label: row.name || AUTOMATIC[row.source] }))} />
        </>
      )}
      <p className="form-note">
        Only orders paid with a code are counted, each to the code it used. Membership renewals and test cards are left out;
        a refunded order counts as refunded, not as received.
      </p>
    </div>
  );
}

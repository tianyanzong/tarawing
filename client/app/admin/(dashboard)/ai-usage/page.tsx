'use client';

import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { AiCallCounts, AiUsageSummary } from '@/lib/types';

const RANGES = [7, 30, 90, 365];
const callsOf = (row: AiCallCounts) => row.used + row.unusable + row.failed;
const number = (value: number) => value.toLocaleString();

export default function AiUsagePage() {
  const [days, setDays] = useState(30);
  const [summary, setSummary] = useState<AiUsageSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    api.get<AiUsageSummary>(`/api/admin/ai-usage?days=${days}`, true)
      .then((result) => { if (current) { setSummary(result); setError(null); } })
      .catch((e) => { if (current) setError(e instanceof ApiError ? e.message : 'Could not load the AI usage.'); });
    return () => { current = false; };
  }, [days]);

  const ready = summary?.days === days ? summary : null;
  // Newest first; days without a call say nothing here.
  const daily = ready ? ready.series.filter(callsOf).reverse() : [];

  return (
    <div>
      <h1 className="page-title mb-8">AI usage</h1>
      <p className="form-note mb-20">
        Every call to an AI provider, with the tokens it reported. Days are UTC. Prices are not known here: see the
        provider&rsquo;s own bill. Nothing on this page says which customer or reading a call was for.
      </p>

      {error && <p className="form-error">{error}</p>}

      <div className="order-filters">
        <label htmlFor="ai-range">Range</label>
        <select id="ai-range" value={days} onChange={(event) => setDays(Number(event.target.value))}>
          {RANGES.map((range) => <option key={range} value={range}>Last {range} days</option>)}
        </select>
      </div>

      {!ready ? !error && <p className="form-note">Loading…</p> : (
        <>
          <div className="stat-grid">
            {[
              { label: `Calls, ${ready.days} days`, value: number(callsOf(ready.totals)) },
              { label: 'Failed or unusable', value: number(ready.totals.failed + ready.totals.unusable) },
              { label: 'Tokens sent', value: number(ready.totals.inputTokens) },
              { label: 'Tokens received', value: number(ready.totals.outputTokens) },
              { label: 'Automatic drafts, running 24 hours', value: `${number(ready.limits.siteUsed)} of ${number(ready.limits.site)}` },
            ].map((card) => (
              <div className="panel" key={card.label}>
                <div className="form-note">{card.label}</div>
                <div className="stat-value">{card.value}</div>
              </div>
            ))}
          </div>
          <p className="form-note mb-20">
            One account gets at most {ready.limits.account} automatic drafts in 24 hours. Over a limit, the draft is left
            for you to write or ask for. Drafts you ask for have no limit: they are in the calls, not in this number.
          </p>

          <h2 className="section-title">By model</h2>
          <UsageTable
            heads={['Provider', 'Model']}
            rows={ready.models.map((row) => ({ names: [row.provider ?? 'Removed provider', row.model], counts: row }))}
          />

          <h2 className="section-title mt-34">Day by day</h2>
          <UsageTable heads={['Day']} rows={daily.map((row) => ({ names: [row.day], counts: row }))} />
        </>
      )}
    </div>
  );
}

function UsageTable({ heads, rows }: { heads: string[]; rows: { names: string[]; counts: AiCallCounts }[] }) {
  return (
    <div className="table-scroll">
      <table className="data-table">
        <thead>
          <tr>
            {heads.map((head) => <th key={head}>{head}</th>)}
            <th>Used</th><th>Unusable</th><th>Failed</th><th>Tokens sent</th><th>Tokens received</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={heads.length + 5}>No AI calls in this time.</td></tr>}
          {rows.map(({ names, counts }, index) => (
            <tr key={`${index}-${names.join()}`}>
              {names.map((name, column) => <td key={heads[column]}>{name}</td>)}
              <td>{number(counts.used)}</td>
              <td>{number(counts.unusable)}</td>
              <td>{number(counts.failed)}</td>
              <td>{number(counts.inputTokens)}</td>
              <td>{number(counts.outputTokens)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

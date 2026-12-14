'use client';

import { useDeepInsights } from './useDeepInsights';
import type { AdminReadingDetail } from '@/lib/types';

/** Writes a draft by AI or by hand; only publishing shows it to the customer. */
export default function DeepInsightsEditor({ reading }: { reading: AdminReadingDetail }) {
  const { text, setText, published, busy, message, error, generate, saveDraft, publish } = useDeepInsights(reading);

  return (
    <div>
      <h3 style={{ fontSize: 16, marginBottom: 6 }}>Deep Insights Report</h3>
      <p className="form-note" style={{ marginBottom: 10 }}>
        {published !== null
          ? 'Published: the customer can read it. Publishing again replaces what they see.'
          : 'Not published: the customer cannot see anything here until you publish.'}
      </p>
      {error && <p className="form-error">{error}</p>}
      {message && <p className="form-success">{message}</p>}
      {reading.type === 'personal_reading' ? (
        <p className="form-note" style={{ marginBottom: 14 }}>A personal reading: write the answer yourself.</p>
      ) : (
        <button className="btn btn-ghost" onClick={generate} disabled={busy} style={{ marginBottom: 14 }}>
          {busy ? 'Working…' : 'Draft with AI'}
        </button>
      )}
      <div className="form-field">
        <label htmlFor="deep-insights-text">Report text ({text.length} characters)</label>
        <textarea id="deep-insights-text" rows={16} value={text} onChange={(e) => setText(e.target.value)} />
      </div>
      <div className="table-actions">
        <button className="btn btn-ghost" onClick={saveDraft} disabled={busy || !text.trim()}>Save draft</button>
        <button className="btn btn-primary" onClick={publish} disabled={busy || !text.trim()}>Publish to customer</button>
      </div>
    </div>
  );
}

'use client';

import { useDeepInsights } from './useDeepInsights';
import type { AdminReadingDetail } from '@/lib/types';

/** Writes a draft by AI or by hand; only publishing shows it to the customer. */
export default function DeepInsightsEditor({ reading }: { reading: AdminReadingDetail }) {
  const {
    sections, length, edit, add, remove, published, busy, message, error, generate, saveDraft, publish,
  } = useDeepInsights(reading);

  return (
    <div>
      <h3 className="small-title mb-6">Deep Insights Report</h3>
      <p className="form-note mb-10">
        {published
          ? 'Published: the customer can read it. Publishing again replaces what they see.'
          : 'Not published: the customer cannot see anything here until you publish.'}
      </p>
      {error && <p className="form-error">{error}</p>}
      {message && <p className="form-success">{message}</p>}
      {reading.type === 'personal_reading' ? (
        <p className="form-note mb-14">A personal reading: write the answer yourself.</p>
      ) : (
        <button className="btn btn-ghost mb-14" onClick={generate} disabled={busy}>
          {busy ? 'Working…' : 'Draft with AI'}
        </button>
      )}
      <p className="form-note">{length} characters. Lines starting with &quot;1.&quot; or &quot;-&quot; become lists.</p>
      {sections.map((section, i) => (
        <fieldset className="report-editor__section" key={section.key}>
          <div className="form-field">
            <label htmlFor={`section-title-${section.key}`}>Section {i + 1} title</label>
            <input id={`section-title-${section.key}`} value={section.title} onChange={(e) => edit(section.key, { title: e.target.value })} />
          </div>
          <div className="form-field">
            <label htmlFor={`section-body-${section.key}`}>Section {i + 1} text</label>
            <textarea id={`section-body-${section.key}`} rows={6} value={section.body} onChange={(e) => edit(section.key, { body: e.target.value })} />
          </div>
          {sections.length > 1 && (
            <button type="button" className="btn btn-ghost btn-compact" onClick={() => remove(section.key)}>Remove section {i + 1}</button>
          )}
        </fieldset>
      ))}
      <button type="button" className="btn btn-ghost btn-compact mb-14" onClick={add}>Add section</button>
      <div className="table-actions">
        <button className="btn btn-ghost" onClick={saveDraft} disabled={busy || !length}>Save draft</button>
        <button className="btn btn-primary" onClick={publish} disabled={busy || !length}>Publish to customer</button>
      </div>
    </div>
  );
}

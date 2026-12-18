'use client';

import { useFollowUpAnswer } from './useFollowUpAnswer';
import type { AdminReadingDetail } from '@/lib/types';

/** Answers the customer's follow-up; only publishing shows it to them. */
export default function FollowUpEditor({ reading }: { reading: AdminReadingDetail }) {
  const { text, setText, published, busy, message, error, generate, saveDraft, publish } = useFollowUpAnswer(reading);

  return (
    <div className="follow-up-editor">
      <h3>Follow-up question</h3>
      <p className="pre-line">{reading.followupQuestion}</p>
      <p className="form-note">
        {published ? 'Answered: the customer can read it.' : 'Waiting: the customer cannot see your answer until you publish.'}
      </p>
      {error && <p className="form-error">{error}</p>}
      {message && <p className="form-success">{message}</p>}
      {reading.type !== 'personal_reading' && (
        <button className="btn btn-ghost btn-compact" onClick={generate} disabled={busy}>
          {busy ? 'Working…' : 'Draft answer with AI'}
        </button>
      )}
      <div className="form-field">
        <label htmlFor="follow-up-answer">Follow-up answer</label>
        <textarea id="follow-up-answer" rows={8} value={text} onChange={(e) => setText(e.target.value)} />
      </div>
      <div className="table-actions">
        <button className="btn btn-ghost" onClick={saveDraft} disabled={busy || !text.trim()}>Save answer draft</button>
        <button className="btn btn-primary" onClick={publish} disabled={busy || !text.trim()}>Publish answer</button>
      </div>
    </div>
  );
}

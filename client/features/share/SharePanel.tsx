'use client';

import { useState } from 'react';
import { useShare } from './useShare';

export default function SharePanel({ readingId, initialKey }: { readingId: string; initialKey: string | null }) {
  const { shareKey, busy, error, share, stop } = useShare(readingId, initialKey);
  const [copied, setCopied] = useState(false);
  const link = shareKey ? `${window.location.origin}/share/${shareKey}` : '';

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      // The link stays in the box for copying by hand.
      setCopied(false);
    }
  }

  return (
    <section className="panel share-panel" aria-label="Share this reading">
      <p className="form-note">
        Anyone with the link can see the draw and its short summary. Your question, your birth details
        and your paid reports are not shown.
      </p>
      {!shareKey && (
        <button className="btn btn-ghost btn-compact" onClick={share} disabled={busy}>Share this reading</button>
      )}
      {shareKey && (
        <>
          <div className="form-field">
            <label htmlFor="share-link">Share link</label>
            <input id="share-link" readOnly value={link} onFocus={(e) => e.target.select()} />
          </div>
          <div className="share-panel__actions">
            <button className="btn btn-ghost btn-compact" onClick={copy}>{copied ? 'Copied' : 'Copy link'}</button>
            <button className="btn btn-ghost btn-compact" onClick={() => { setCopied(false); stop(); }} disabled={busy}>
              Stop sharing
            </button>
          </div>
        </>
      )}
      {error && <p className="form-error">{error}</p>}
    </section>
  );
}

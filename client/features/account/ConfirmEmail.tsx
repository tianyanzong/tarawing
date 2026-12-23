'use client';
import { useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { useUserAuth } from '@/lib/auth';

/** Says that something free waits for a confirmed email address, and sends the link again. */
export default function ConfirmEmail({ reason, onCheck }: { reason: string; onCheck: () => void }) {
  const { session } = useUserAuth();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (!session) return;
    setBusy(true); setError(null); setMessage(null);
    try {
      await api.post('/api/auth/resend-verification', { email: session.email });
      setMessage('A new link is on its way.');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not send the link.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ marginBottom: 14 }}>
      <p className="form-note" style={{ marginBottom: 10 }}>
        Confirm your email address{session ? ` (${session.email})` : ''} {reason}. We sent you a link when you registered.
      </p>
      <div className="settings-item-actions">
        <button className="btn btn-ghost btn-compact" type="button" onClick={send} disabled={busy}>
          {busy ? 'Sending...' : 'Send the link again'}
        </button>
        <button className="btn btn-ghost btn-compact" type="button" onClick={onCheck}>I have confirmed it</button>
      </div>
      {message && <p className="form-success" role="status">{message}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  );
}

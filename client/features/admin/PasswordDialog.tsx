'use client';
import { useState } from 'react';
import { ApiError } from '@/lib/api';

interface PasswordDialogProps {
  title: string;
  message: string;
  action: string;
  /** Does it with the password; a failure is shown here and the dialog stays open. */
  onConfirm: (currentPassword: string) => Promise<void>;
  onClose: () => void;
}

/** Asks for the admin's own password before something a sign-in left open must not be enough for. */
export default function PasswordDialog({ title, message, action, onConfirm, onClose }: PasswordDialogProps) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await onConfirm(password);
      onClose();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not make this change.');
      setBusy(false);
    }
  }

  return (
    <div
      className="payment-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.currentTarget === event.target) onClose();
      }}
    >
      <form onSubmit={submit} className="payment-dialog contact-dialog" role="dialog" aria-modal="true" aria-labelledby="password-dialog-title">
        <h2 id="password-dialog-title" className="level-title">{title}</h2>
        <p className="form-note">{message}</p>
        <div className="form-field">
          <label htmlFor="own-password">Your password</label>
          <input
            id="own-password"
            type="password"
            required
            autoFocus
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="payment-dialog__actions">
          <button className="btn btn-ghost" type="button" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Saving...' : action}</button>
        </div>
      </form>
    </div>
  );
}

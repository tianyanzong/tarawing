'use client';
import { useState } from 'react';
import { useAccountData } from './useAccountData';

export default function AccountData() {
  const { busy, error, download, remove } = useAccountData();
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState('');

  function submit(e: React.FormEvent) {
    e.preventDefault();
    remove(password);
  }

  return (
    <div className="panel account-data">
      <h3 style={{ fontSize: 17, marginBottom: 16 }}>Your data</h3>
      <p className="form-note">Download your details, readings, orders and messages as a file.</p>
      <button type="button" className="btn btn-ghost" onClick={download} disabled={busy}>Download my data</button>

      <p className="form-note account-data__delete">
        Deleting your account removes your readings and messages for good. Payment records are kept without your name or email.
      </p>
      {confirming ? (
        <form onSubmit={submit}>
          <div className="form-field">
            <label htmlFor="delete-password">Current password, to delete your account</label>
            <input id="delete-password" type="password" autoComplete="current-password" required
              value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div className="account-data__actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>Delete for good</button>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirming(false)}>Keep my account</button>
          </div>
        </form>
      ) : (
        <button type="button" className="btn btn-ghost" onClick={() => setConfirming(true)}>Delete my account</button>
      )}
      {error && <p className="form-error">{error}</p>}
    </div>
  );
}

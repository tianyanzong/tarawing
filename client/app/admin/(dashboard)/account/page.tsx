'use client';
import { useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { useAdminAuth } from '@/lib/auth';
import SignOutEverywhere from '@/features/account/SignOutEverywhere';
import TwoFactorPanels from '@/features/adminSecurity/TwoFactorPanels';

export default function AdminPasswordPage() {
  const { session: self, signIn, signOut } = useAdminAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null); setSaved(false);
    try {
      // The change ends every earlier sign-in, this tab's included: the answer brings a new cookie.
      const { expiresAt } = await api.post<{ expiresAt: number }>(
        '/api/admin/change-password', { currentPassword, newPassword }, true,
      );
      await signIn(expiresAt, self ?? undefined);
      setCurrentPassword(''); setNewPassword('');
      setSaved(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not change your password.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="narrow-form">
      <h1 className="page-title">Sign-in and security</h1>
      <form onSubmit={save} className="panel">
        <div className="form-field">
          <label htmlFor="current-password">Current password</label>
          <input id="current-password" type="password" autoComplete="current-password" required
            value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
        </div>
        <div className="form-field">
          <label htmlFor="new-password">New password (min. 12 characters)</label>
          <input id="new-password" type="password" autoComplete="new-password" required minLength={12}
            value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
        </div>
        {error && <p className="form-error">{error}</p>}
        {saved && <p className="form-success">Password updated.</p>}
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? 'Updating…' : 'Change password'}
        </button>
      </form>
      <SignOutEverywhere who="admin" onDone={signOut} />
      <TwoFactorPanels />
    </div>
  );
}

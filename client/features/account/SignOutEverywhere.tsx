'use client';
import { useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { Who } from '@/lib/authStorage';

const PATH: Record<Who, string> = { user: '/api/auth/logout-everywhere', admin: '/api/admin/logout-everywhere' };

/** Ends every sign-in of the account, for a lost phone or a shared computer. `onDone` signs this tab out; `children` lists them. */
export default function SignOutEverywhere({ who, onDone, children }: { who: Who; onDone: () => void; children?: React.ReactNode }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signOutEverywhere() {
    setBusy(true); setError(null);
    try {
      await api.post(PATH[who], {}, who === 'admin');
      onDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not sign you out everywhere.');
      setBusy(false);
    }
  }

  return (
    <div className="panel mt-20">
      <h2 className="card-title mb-8">Signed-in devices</h2>
      {children}
      <p className="form-note mb-14">Lost a phone, or used a shared computer? This ends every sign-in, this one too.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="button" className="btn btn-ghost" onClick={signOutEverywhere} disabled={busy}>
        {busy ? 'Signing out…' : 'Sign out on every device'}
      </button>
    </div>
  );
}

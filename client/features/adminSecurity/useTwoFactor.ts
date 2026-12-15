'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { useAdminAuth } from '@/lib/auth';
import type { EnrolmentSecret } from './Enrolment';

export interface TwoFactorStatus {
  required: boolean;
  enrolled: boolean;
  recoveryCodesLeft: number;
}

/** The signed-in admin's two-step sign-in: its state and the three changes to it. */
export function useTwoFactor() {
  const { session: self, signIn } = useAdminAuth();
  const [status, setStatus] = useState<TwoFactorStatus | null>(null);
  const [secret, setSecret] = useState<EnrolmentSecret | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api.get<TwoFactorStatus>('/api/admin/2fa', true)
    .then(setStatus)
    .catch((err) => setError(err instanceof ApiError ? err.message : 'Could not load two-step sign-in.')), []);
  useEffect(() => { void load(); }, [load]);

  async function run(action: () => Promise<void>) {
    setBusy(true); setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not change two-step sign-in.');
    } finally {
      setBusy(false);
    }
  }

  // Each change ends or replaces earlier sign-ins: keep the token it returns.
  const keep = (token: string) => signIn(token, self ? { ...self } : undefined);

  return {
    status, secret, recoveryCodes, error, busy,
    start: (currentPassword: string, code?: string) => run(async () => {
      setSecret(await api.post<EnrolmentSecret>('/api/admin/2fa/setup', { currentPassword, ...(code ? { code } : {}) }, true));
    }),
    confirm: (code: string) => run(async () => {
      const done = await api.post<{ token: string; recoveryCodes: string[] }>('/api/admin/2fa/confirm', { code }, true);
      await keep(done.token);
      setSecret(null); setRecoveryCodes(done.recoveryCodes);
      await load();
    }),
    setRequired: (required: boolean, code: string) => run(async () => {
      const done = await api.put<{ token: string }>('/api/admin/2fa/policy', { required, code }, true);
      await keep(done.token);
      await load();
    }),
    dismissRecoveryCodes: () => setRecoveryCodes(null),
  };
}

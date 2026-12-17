'use client';
import { useState } from 'react';
import { api, ApiError, downloadFile } from '@/lib/api';
import { useUserAuth } from '@/lib/auth';

const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

/** Taking a copy of the account's data, and removing the account. */
export function useAccountData() {
  const { signOut } = useUserAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(work: () => Promise<void>, fallback: string) {
    setBusy(true); setError(null);
    try {
      await work();
    } catch (e) {
      setError(message(e, fallback));
    } finally {
      setBusy(false);
    }
  }

  const download = () => run(
    () => downloadFile('/api/auth/export', 'tarawing-data.json'),
    'Could not prepare your data.',
  );
  const remove = (currentPassword: string) => run(async () => {
    await api.post('/api/auth/delete-account', { currentPassword });
    signOut();
    // A full load, so that nothing of the account stays in this tab.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign('/');
  }, 'Could not delete your account.');

  return { busy, error, download, remove };
}

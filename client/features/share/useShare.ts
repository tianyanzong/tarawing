'use client';

import { useState } from 'react';
import { api, ApiError } from '@/lib/api';

/** Opens and closes the share link of one of the visitor's readings. */
export function useShare(readingId: string, initialKey: string | null) {
  const [shareKey, setShareKey] = useState(initialKey);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function change(request: () => Promise<string | null>) {
    setBusy(true); setError(null);
    try {
      setShareKey(await request());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not change the share link.');
    } finally {
      setBusy(false);
    }
  }

  const share = () => change(async () => (
    await api.post<{ shareKey: string }>(`/api/readings/${readingId}/share`)
  ).shareKey);
  const stop = () => change(async () => {
    await api.del(`/api/readings/${readingId}/share`);
    return null;
  });

  return { shareKey, busy, error, share, stop };
}

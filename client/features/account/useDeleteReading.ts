'use client';

import { useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { useSession } from '@/state/sessionStore';

const WARNING = 'Delete this reading and its reports? This cannot be undone. Payment records are kept.';

/** Deletes a saved reading after the visitor confirms, and drops the tab's copy. */
export function useDeleteReading(onDeleted: (id: string) => void) {
  const { dispatch } = useSession();
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function remove(id: string) {
    if (!window.confirm(WARNING)) return;
    setDeleting(id); setError(null);
    try {
      await api.del(`/api/readings/${id}`);
      dispatch({ type: 'forgot', id });
      onDeleted(id);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not delete the reading.');
    } finally {
      setDeleting(null);
    }
  }

  return { remove, deleting, error };
}

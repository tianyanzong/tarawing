'use client';
import { useState } from 'react';
import { api, ApiError } from '@/lib/api';

/** The owner's note on what came of a reading. */
export function useOutcomeNote(readingId: string, initial: string | null) {
  const [note, setNote] = useState(initial || '');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function change(value: string) {
    setNote(value);
    setSaved(false);
  }

  async function save() {
    setBusy(true); setError(null);
    try {
      const data = await api.put<{ outcomeNote: string | null }>(`/api/readings/${readingId}/outcome`, { note });
      setNote(data.outcomeNote || '');
      setSaved(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save your note.');
    } finally {
      setBusy(false);
    }
  }

  return { note, change, save, busy, saved, error };
}

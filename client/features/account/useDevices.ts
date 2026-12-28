'use client';
import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { SignedInDevice } from '@/lib/types';

const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

/** Where the customer is signed in, and ending one of those sign-ins. */
export function useDevices() {
  const [devices, setDevices] = useState<SignedInDevice[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.get<SignedInDevice[]>('/api/auth/sessions').then(setDevices)
      .catch((e) => setError(message(e, 'Could not load your devices.')));
  }, []);

  async function end(id: string) {
    setBusyId(id); setError(null);
    try {
      await api.del(`/api/auth/sessions/${id}`);
      setDevices((current) => current.filter((device) => device.id !== id));
    } catch (e) {
      setError(message(e, 'Could not sign that device out.'));
    } finally {
      setBusyId(null);
    }
  }

  return { devices, busyId, error, end };
}

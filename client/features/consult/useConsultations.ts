'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { Consultation } from '@/lib/types';

/** The signed-in customer's questions, what each cost and their replies. */
export function useConsultations(enabled: boolean) {
  const [rows, setRows] = useState<Consultation[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => api.get<Consultation[]>('/api/consultations')
    .then((all) => { setRows(all); setError(null); })
    .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load your questions.')), []);

  useEffect(() => {
    if (enabled) load();
  }, [enabled, load]);

  return { rows: enabled ? rows : null, error, reload: load };
}

'use client';

import { useState } from 'react';
import { api, ApiError } from '@/lib/api';

/** Creates a reading and tracks the request for one astrology form. */
export function useReadingRequest<Result>() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState<{ id: string; result: Result } | null>(null);

  async function request(body: Record<string, unknown>) {
    setLoading(true); setError(null); setReading(null);
    try {
      const response = await api.post<{ id: string; resultBasic: Result }>('/api/readings', body);
      setReading({ id: response.id, result: response.resultBasic });
    } catch (e) {
      // Validation errors say which field is wrong; prefer that to the summary.
      const detail = e instanceof ApiError && Array.isArray(e.details)
        ? (e.details[0] as { message?: string } | undefined)?.message : undefined;
      setError(detail ?? (e instanceof ApiError ? e.message : 'Could not cast the chart. Please try again.'));
    } finally {
      setLoading(false);
    }
  }

  return { loading, error, reading, request, setError };
}

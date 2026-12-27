'use client';
import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { AdminReadingSummary, CursorPage } from '@/lib/types';

const NOTHING_ASKED = { q: '', type: '' };

/** The list of readings, page by page, with what it is searched for. */
export function useAdminReadings() {
  const [rows, setRows] = useState<AdminReadingSummary[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  // What the rows on screen answer; the field may already say something else.
  const [asked, setAsked] = useState(NOTHING_ASKED);

  function fetchRows(search: typeof NOTHING_ASKED, cursor?: string) {
    const params = new URLSearchParams();
    if (search.q) params.set('q', search.q);
    if (search.type) params.set('type', search.type);
    if (cursor) params.set('cursor', cursor);
    return api.get<CursorPage<AdminReadingSummary>>(`/api/admin/readings?${params}`, true)
      .then((page) => {
        setRows((current) => cursor ? [...(current || []), ...page.items] : page.items);
        setNextCursor(page.nextCursor);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load readings.'))
      .finally(() => setLoading(false));
  }

  function ask(search: typeof NOTHING_ASKED, cursor?: string) {
    setLoading(true);
    setError(null);
    setAsked(search);
    void fetchRows(search, cursor);
  }

  useEffect(() => { void fetchRows(NOTHING_ASKED); }, []);

  return {
    rows, nextCursor, loading, error, q, setQ, type: asked.type,
    searching: !!(asked.q || asked.type),
    search: () => ask({ ...asked, q: q.trim() }),
    changeType: (type: string) => ask({ q: q.trim(), type }),
    loadMore: () => { if (nextCursor) ask(asked, nextCursor); },
  };
}

export type AdminReadings = ReturnType<typeof useAdminReadings>;

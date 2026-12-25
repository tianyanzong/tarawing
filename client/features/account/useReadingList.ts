'use client';

import { useRef, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { CursorPage, ReadingSummary } from '@/lib/types';

/** `from` and `to` are days on the visitor's own calendar, both included. */
export interface ReadingSearch { q: string; type: string; from: string; to: string }
export const NO_SEARCH: ReadingSearch = { q: '', type: '', from: '', to: '' };

const startOf = (day: string, daysLater = 0) => {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date + daysLater).toISOString();
};

function addressOf({ q, type, from, to }: ReadingSearch, cursor?: string) {
  const params = new URLSearchParams();
  if (q.trim()) params.set('q', q.trim());
  if (type) params.set('type', type);
  if (from) params.set('from', startOf(from));
  if (to) params.set('to', startOf(to, 1));
  if (cursor) params.set('cursor', cursor);
  const query = params.toString();
  return `/api/readings${query ? `?${query}` : ''}`;
}

/** The customer's saved readings: a page at a time, all of them or those a search finds. */
export function useReadingList() {
  const [readings, setReadings] = useState<ReadingSummary[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  /** The search the shown list answers, which the form may have moved on from. */
  const [search, setSearch] = useState(NO_SEARCH);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const newest = useRef(0);

  async function load(wanted: ReadingSearch, cursor?: string) {
    newest.current += 1;
    const mine = newest.current;
    setLoading(true);
    setError(null);
    try {
      const page = await api.get<CursorPage<ReadingSummary>>(addressOf(wanted, cursor));
      // A later search was asked for meanwhile: its answer is the one to show.
      if (mine !== newest.current) return;
      setReadings((current) => (cursor ? [...(current || []), ...page.items] : page.items));
      setNextCursor(page.nextCursor);
      setSearch(wanted);
    } catch (e) {
      if (mine === newest.current) setError(e instanceof ApiError ? e.message : 'Could not load readings.');
    } finally {
      if (mine === newest.current) setLoading(false);
    }
  }

  return {
    readings,
    search,
    loading,
    error,
    searching: Object.values(search).some(Boolean),
    find: (wanted: ReadingSearch) => load(wanted),
    reload: () => load(search),
    more: nextCursor ? () => load(search, nextCursor) : null,
    remove: (id: string) => setReadings((current) => current?.filter((r) => r.id !== id) ?? null),
    clear() {
      newest.current += 1;
      setReadings(null);
      setNextCursor(null);
      setSearch(NO_SEARCH);
    },
  };
}

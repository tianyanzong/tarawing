'use client';
import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { DailyCard, DailyTopic } from '@/lib/types';

/** The visitor's own calendar date, as YYYY-MM-DD. */
const today = () => new Date().toLocaleDateString('en-CA');
const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

/** Today's card: whether it has been drawn, and drawing it. */
export function useDailyCard(onDrawn: () => void) {
  const [card, setCard] = useState<DailyCard | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.get<DailyCard | null>(`/api/daily-card?date=${today()}`)
      .then((data) => setCard(data?.card ? data : null))
      .catch((e) => setError(message(e, 'Could not check today’s card.')))
      .finally(() => setLoaded(true));
  }, []);

  async function draw(topic: DailyTopic | '') {
    setBusy(true); setError(null);
    try {
      setCard(await api.post<DailyCard>('/api/daily-card', { date: today(), ...(topic ? { topic } : {}) }));
      onDrawn();
    } catch (e) {
      setError(message(e, 'Could not draw today’s card.'));
    } finally {
      setBusy(false);
    }
  }

  return { card, loaded, busy, error, draw };
}

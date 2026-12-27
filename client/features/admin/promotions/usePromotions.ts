'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { refusalText } from '@/features/admin/useMembershipSettings';
import type { Promotion, PromotionResults, PromotionSettings, PromotionsView } from '@/lib/types';

export type NewPromotion = Record<string, unknown>;
export type PromotionChange = Partial<Pick<Promotion, 'status' | 'endsAt' | 'showAtCheckout' | 'name'>> & { channel?: string };

/** The promotions page: what there is, and each change an admin makes to it. */
export function usePromotions() {
  const [view, setView] = useState<PromotionsView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => api.get<PromotionsView>('/api/admin/promotions', true)
    .then(setView)
    .catch((e) => setError(refusalText(e, 'Could not load the promotions.')));

  useEffect(() => { load(); }, []);

  /** Answers with what the server sent, or null when it refused; `error` then says why. */
  async function run<T>(fallback: string, request: () => Promise<T>): Promise<T | null> {
    setBusy(true); setError(null);
    try {
      const answer = await request();
      await load();
      return answer;
    } catch (e) {
      setError(refusalText(e, fallback));
      return null;
    } finally {
      setBusy(false);
    }
  }

  const create = (body: NewPromotion) => run('Could not create the promotion.', () => api.post<Promotion>('/api/admin/promotions', body, true));
  const change = (id: string, body: PromotionChange) => run(
    'Could not change the promotion.', () => api.put<Promotion>(`/api/admin/promotions/${id}`, body, true),
  );
  const saveSettings = (settings: PromotionSettings) => run(
    'Could not save the automatic coupons.', () => api.put<PromotionSettings>('/api/admin/promotion-settings', settings, true),
  );

  return { view, error, busy, create, change, saveSettings };
}

/** Paid orders and money by channel and by promotion, over the last days (0 for all time). */
export function usePromotionResults(days: number) {
  const [results, setResults] = useState<PromotionResults | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    api.get<PromotionResults>(`/api/admin/promotion-results?days=${days}`, true)
      .then((next) => { if (current) { setResults(next); setError(null); } })
      .catch((e) => { if (current) setError(refusalText(e, 'Could not load the results.')); });
    return () => { current = false; };
  }, [days]);

  return { results, error };
}

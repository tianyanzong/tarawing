'use client';

import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { Coupon, CouponPage } from '@/lib/types';

const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

/** The customer's coupons and invitation, and adding a code they were given. */
export function useCoupons() {
  const [page, setPage] = useState<CouponPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);

  useEffect(() => {
    api.get<CouponPage>('/api/coupons').then(setPage).catch((e) => setError(message(e, 'Could not load your coupons.')));
  }, []);

  async function add(code: string) {
    setAdding(true); setRefusal(null);
    try {
      const coupons = await api.post<Coupon[]>('/api/coupons', { code });
      setPage((current) => (current ? { ...current, coupons } : current));
      return true;
    } catch (e) {
      setRefusal(message(e, 'Could not add this code.'));
      return false;
    } finally {
      setAdding(false);
    }
  }

  return { page, error, adding, refusal, add };
}

'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { LEVEL_NAME } from '@/lib/labels';
import { usePaymentFlow } from '@/features/payment/usePaymentFlow';
import type { MembershipPeriod, MembershipStatus, NewOrder, PaidLevel } from '@/lib/types';

/** The signed-in customer's membership: starting the trial and buying a plan. */
export function useMembership(signedIn: boolean) {
  const [status, setStatus] = useState<MembershipStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [trialBusy, setTrialBusy] = useState(false);
  const [submittedFor, setSubmittedFor] = useState<string | null>(null);
  const [portalBusy, setPortalBusy] = useState(false);
  // Coming back from Stripe: the server hears from Stripe a moment later, so ask again for a little while.
  const [paidReturn] = useState(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('paid') === '1');

  const load = useCallback(() => api.get<MembershipStatus>('/api/membership')
    .then((next) => { setStatus(next); setError(null); })
    .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load your membership.')), []);

  useEffect(() => {
    if (signedIn) load();
  }, [signedIn, load]);

  useEffect(() => {
    if (!signedIn || !paidReturn) return;
    let tries = 0;
    const timer = window.setInterval(() => {
      tries += 1;
      load();
      if (tries >= 10) window.clearInterval(timer);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [signedIn, paidReturn, load]);

  /** Stripe's own page, where the card is changed or the subscription cancelled. */
  async function managePortal() {
    setPortalBusy(true); setError(null);
    try {
      const { url } = await api.post<{ url: string }>('/api/membership/portal');
      window.location.assign(url);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not open the subscription page.');
      setPortalBusy(false);
    }
  }

  const payment = usePaymentFlow({ onSubmitted: (order) => setSubmittedFor(order.reference) });

  async function startTrial() {
    setTrialBusy(true); setError(null);
    try {
      await api.post('/api/membership/trial');
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not start the trial.');
    } finally {
      setTrialBusy(false);
    }
  }

  const buy = (level: PaidLevel, period: MembershipPeriod) => {
    setSubmittedFor(null);
    return payment.open({
      product: `${LEVEL_NAME[level]} membership`,
      afterwards: 'An admin checks the payment before your membership starts. Paid by card, it renews at this same price until you cancel.',
    }, () => api.post<NewOrder>('/api/membership/orders', { level, period }));
  };

  return {
    status: signedIn ? status : null, error, trialBusy, startTrial, buy, payment, submittedFor,
    managePortal, portalBusy, paidReturn, refresh: load,
  };
}

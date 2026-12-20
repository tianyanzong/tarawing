'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { usePaymentFlow } from '@/features/payment/usePaymentFlow';
import type { MembershipPeriod, MembershipStatus, NewOrder, PaidLevel } from '@/lib/types';

/** The signed-in customer's membership: starting the trial and buying a plan. */
export function useMembership(signedIn: boolean) {
  const [status, setStatus] = useState<MembershipStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [trialBusy, setTrialBusy] = useState(false);
  const [submittedFor, setSubmittedFor] = useState<string | null>(null);
  const [bought, setBought] = useState<{ level: PaidLevel; period: MembershipPeriod } | null>(null);

  const load = useCallback(() => api.get<MembershipStatus>('/api/membership')
    .then((next) => { setStatus(next); setError(null); })
    .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load your membership.')), []);

  useEffect(() => {
    if (signedIn) load();
  }, [signedIn, load]);

  const payment = usePaymentFlow((session) => setSubmittedFor(session.reference));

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
    setBought({ level, period });
    setSubmittedFor(null);
    return payment.open(() => api.post<NewOrder>('/api/membership/orders', { level, period }));
  };

  return {
    status: signedIn ? status : null, error, trialBusy, startTrial, buy, payment, bought, submittedFor,
  };
}

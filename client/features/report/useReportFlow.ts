'use client';

import { useEffect, useState } from 'react';
import { api, downloadFile, ApiError } from '@/lib/api';
import type { PaymentMethod, ReadingView } from '@/lib/types';
import { useSession } from '@/state/sessionStore';

export type Tier = 'detail' | 'deep_insights';

export interface PaymentSession {
  tier: Tier;
  amountCents: number;
  orderId: string;
}

/** Loads one reading's reports and runs the actions that unlock them. */
export function useReportFlow(readingId: string) {
  const { state, dispatch } = useSession();
  const [view, setView] = useState<ReadingView | null>(null);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [selectedMethodId, setSelectedMethodId] = useState('');
  const [paymentSession, setPaymentSession] = useState<PaymentSession | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  /** Marks the page busy while one action runs and reports why it failed. */
  async function run(label: string, fallback: string, action: () => Promise<void>) {
    setBusy(label); setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : fallback);
    } finally {
      setBusy(null);
    }
  }

  // The server decides what still exists and whose it is; the tab copy follows.
  async function refresh() {
    try {
      const next = await api.get<ReadingView>(`/api/readings/${readingId}`);
      if (!next.owned) dispatch({ type: 'forgot', id: readingId });
      setView(next);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) dispatch({ type: 'forgot', id: readingId });
      setError(e instanceof ApiError ? e.message : 'Could not load this reading.');
    }
  }

  useEffect(() => {
    refresh();
  }, [readingId]); // eslint-disable-line react-hooks/exhaustive-deps

  function generateSimpleReport() {
    const { epoch } = state;
    return run('simple', 'Could not generate the report.', async () => {
      const res = await api.post<{ simpleReport: string; saved: boolean }>(`/api/readings/${readingId}/simple-report`);
      if (res.saved) await refresh();
      // The server does not keep an anonymous report, so the tab does.
      else dispatch({ type: 'simpleReport', id: readingId, epoch, text: res.simpleReport });
    });
  }

  function openPayment(tier: Tier) {
    if (!view) return undefined;
    return run('open-payment', 'Could not open the payment dialog.', async () => {
      const methods = await api.get<PaymentMethod[]>('/api/payment-methods');
      setPaymentMethods(methods);
      setSelectedMethodId(methods[0]?.id || '');

      let orderId = tier === 'detail' ? view.detailPayment.orderId : view.deepInsights.orderId;
      let amountCents = tier === 'detail'
        ? (view.detailPayment.amountCents || view.pricing?.detailCents || 0)
        : (view.pricing?.deepInsightsCents || 0);

      if (!orderId) {
        const order = await api.post<{ id: string; amountCents: number }>('/api/orders', { readingId, tier });
        orderId = order.id;
        amountCents = order.amountCents;
      }

      if (!orderId) throw new Error('Could not create an order for this report.');
      setPaymentSession({ tier, amountCents, orderId });
    });
  }

  const skipDetailPayment = () => run('skip', 'Could not open the detailed report.', async () => {
    await api.post(`/api/readings/${readingId}/detail/skip-payment`);
    setPaymentSession(null);
    await refresh();
  });

  function completePayment() {
    if (!paymentSession || !selectedMethodId) return undefined;
    return run('complete-payment', 'Could not submit the payment.', async () => {
      await api.post(`/api/orders/${paymentSession.orderId}/submit-payment`, { paymentMethodId: selectedMethodId });
      setPaymentSession(null);
      await refresh();
    });
  }

  const exportPdf = (tier: Tier) => run(
    tier === 'detail' ? 'pdf-detail' : 'pdf-deep-insights',
    'Could not export the PDF.',
    () => downloadFile(
      `/api/readings/${readingId}/export-pdf${tier === 'detail' ? '' : '?tier=deep_insights'}`,
      tier === 'detail' ? 'tarawing-detailed-report.pdf' : 'tarawing-deep-insights-report.pdf',
    ),
  );

  return {
    view,
    simpleReport: view?.simpleReport || state.simpleReports[readingId] || null,
    busy,
    error,
    payment: {
      session: paymentSession,
      methods: paymentMethods,
      selectedMethodId,
      select: setSelectedMethodId,
      open: openPayment,
      close: () => setPaymentSession(null),
      skip: skipDetailPayment,
      complete: completePayment,
    },
    refresh,
    generateSimpleReport,
    exportPdf,
  };
}

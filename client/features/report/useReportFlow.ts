'use client';

import { useEffect, useRef, useState } from 'react';
import { api, downloadFile, ApiError } from '@/lib/api';
import { useUserAuth } from '@/lib/auth';
import { useCardCheckout } from '@/features/payment/useCardCheckout';
import type { DetailPreview, PaymentMethod, ReadingView, ReportDoc } from '@/lib/types';
import { useSession } from '@/state/sessionStore';

export type Tier = 'detail' | 'deep_insights';

export interface PaymentSession {
  orderId: string;
  amountCents: number;
  reference: string;
}

/** Loads one reading's reports and runs the actions on them. */
export function useReportFlow(readingId: string) {
  const { status } = useUserAuth();
  const { state, dispatch } = useSession();
  const [view, setView] = useState<ReadingView | null>(null);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [selectedMethodId, setSelectedMethodId] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentSession, setPaymentSession] = useState<PaymentSession | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [followUpText, setFollowUpText] = useState('');
  const [paymentTier, setPaymentTier] = useState<Tier>('deep_insights');
  const [preview, setPreview] = useState<DetailPreview | null>(null);
  // Back from Stripe's page with ?paid=1.
  const [paidReturn] = useState(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('paid') === '1');
  const card = useCardCheckout();
  // The free report is asked for once per reading and account state.
  const asked = useRef('');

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
      const res = await api.post<{ simpleReport: string; simpleReportDoc?: ReportDoc | null; saved: boolean }>(`/api/readings/${readingId}/simple-report`);
      if (res.saved) await refresh();
      // The server does not keep an anonymous report, so the tab does.
      else dispatch({ type: 'simpleReport', id: readingId, epoch, text: res.simpleReport, doc: res.simpleReportDoc });
    });
  }

  // The free report is shown without being asked for. Signing in asks again, so
  // that the report is saved to the account.
  // Opening someone else's anonymous link while signed in must not claim it, so a
  // signed-in visitor only asks for a reading that is theirs or was drawn in this tab.
  const inThisTab = state.history.some((item) => item.id === readingId)
    || Object.values(state.results).some((item) => item.id === readingId);
  const wanted = !!view?.owned && !view.simpleReport && status !== 'loading'
    && (status === 'authenticated' ? (view.mine || inThisTab) : !state.simpleReports[readingId]);
  useEffect(() => {
    const key = `${readingId}:${status}`;
    if (!wanted || asked.current === key) return;
    asked.current = key;
    generateSimpleReport();
  }, [wanted, readingId, status]); // eslint-disable-line react-hooks/exhaustive-deps

  // A visitor may read the first section of the detailed report; the rest needs an account.
  const wantsPreview = !!view?.owned && status === 'anonymous' && view.type !== 'personal_reading';
  useEffect(() => {
    if (!wantsPreview || !(view?.simpleReport || state.simpleReports[readingId])) return;
    let current = true;
    api.post<DetailPreview>(`/api/readings/${readingId}/detail-preview`)
      .then((next) => { if (current) setPreview(next); })
      .catch(() => { if (current) setPreview(null); });
    return () => { current = false; };
  }, [wantsPreview, readingId, view?.simpleReport, state.simpleReports]);

  // Back from Stripe: the server hears of the payment a moment later, so look again for a little while.
  useEffect(() => {
    if (!paidReturn) return;
    let tries = 0;
    const timer = window.setInterval(() => {
      tries += 1;
      refresh();
      if (tries >= 10) window.clearInterval(timer);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [readingId, paidReturn]); // eslint-disable-line react-hooks/exhaustive-deps

  const openDetail = () => run('detail', 'Could not open the detailed report.', async () => {
    // Free only after confirming the email address; buying it does not wait for that.
    if (view?.pricing?.detailNeedsEmail) {
      await startPayment('detail');
      return;
    }
    try {
      setView(await api.post<ReadingView>(`/api/readings/${readingId}/detail`));
    } catch (e) {
      // The free days are over: the report is bought like Deep Insights.
      if (e instanceof ApiError && e.status === 402) {
        await startPayment('detail');
        return;
      }
      throw e;
    }
  });

  async function startPayment(tier: Tier) {
    const [methods] = await Promise.all([api.get<PaymentMethod[]>('/api/payment-methods'), card.check()]);
    // Asked every time: the server reuses an unpaid order and gives it today's price.
    const order = await api.post<{ id: string; amountCents: number; reference: string; status?: string }>(
      '/api/orders', { readingId, tier },
    );
    // A member's price of nothing is not paid: the report goes straight to being written.
    if (order.status === 'paid') {
      await refresh();
      return;
    }
    setPaymentMethods(methods);
    setSelectedMethodId(methods[0]?.id || '');
    setPaymentReference('');
    setPaymentTier(tier);
    setPaymentSession({ orderId: order.id, amountCents: order.amountCents, reference: order.reference });
  }

  const openPayment = () => run('open-payment', 'Could not open the payment dialog.', () => startPayment('deep_insights'));

  function completePayment() {
    if (!paymentSession || !selectedMethodId) return undefined;
    return run('complete-payment', 'Could not submit the payment.', async () => {
      await api.post(`/api/orders/${paymentSession.orderId}/submit-payment`, {
        paymentMethodId: selectedMethodId,
        paymentReference: paymentReference.trim() || undefined,
      });
      setPaymentSession(null);
      await refresh();
    });
  }

  const askFollowUp = () => run('follow-up', 'Could not send your question.', async () => {
    setView(await api.post<ReadingView>(`/api/readings/${readingId}/follow-up`, { question: followUpText.trim() }));
    await refresh();
  });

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
    simpleReportDoc: view?.simpleReport ? view.simpleReportDoc : state.simpleReportDocs[readingId],
    busy,
    error,
    payment: {
      session: paymentSession,
      methods: paymentMethods,
      selectedMethodId,
      select: setSelectedMethodId,
      reference: paymentReference,
      setReference: setPaymentReference,
      open: openPayment,
      card: { available: card.available, busy: card.busy, error: card.error, pay: () => (paymentSession ? card.pay(paymentSession.orderId) : undefined) },
      tier: paymentTier,
      close: () => setPaymentSession(null),
      complete: completePayment,
    },
    preview,
    paidReturn,
    refresh,
    generateSimpleReport,
    openDetail,
    exportPdf,
    followUp: { text: followUpText, change: setFollowUpText, send: askFollowUp },
  };
}

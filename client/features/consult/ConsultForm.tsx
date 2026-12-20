'use client';

import { useState } from 'react';
import Link from 'next/link';
import QuestionList from './QuestionList';
import { useConsultations } from './useConsultations';
import { usePricingOffer } from '@/features/membership/usePricingOffer';
import { usePaymentFlow } from '@/features/payment/usePaymentFlow';
import PaymentDialog from '@/features/report/PaymentDialog';
import SessionForm from '@/features/readings/SessionForm';
import { api, ApiError } from '@/lib/api';
import { useUserAuth } from '@/lib/auth';
import { money } from '@/lib/labels';
import type { Consultation, NewConsultation, NewOrder } from '@/lib/types';
import { useConsultationsOpen } from '@/lib/useSiteFeatures';
import { useDraft } from '@/state/sessionStore';

export default function ConsultForm() {
  const open = useConsultationsOpen();
  const { status } = useUserAuth();
  const signedIn = status === 'authenticated';
  const { rows, error: listError, reload } = useConsultations(signedIn);
  const { pricing } = usePricingOffer(status === 'loading' ? null : signedIn);
  const price = pricing?.member?.prices.find((row) => row.key === 'consultation') ?? null;
  const [{ question }, setDraft] = useDraft('consult');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<NewConsultation | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paying, setPaying] = useState<string | null>(null);
  const payment = usePaymentFlow(async () => { setSubmitted(true); await reload(); });

  async function send() {
    if (!question.trim()) { setError('Write the question you want to ask.'); return; }
    setSending(true); setError(null); setSent(null); setSubmitted(false);
    try {
      setSent(await api.post<NewConsultation>('/api/consultations', { question: question.trim() }));
      setDraft({ question: '' });
      await reload();
    } catch (e) {
      // A question that asks for help comes back with where to find it.
      setError(e instanceof ApiError ? e.message : 'Your question could not be sent. Please try again.');
    } finally {
      setSending(false);
    }
  }

  const pay = (row: Consultation) => {
    if (!row.orderId) return;
    const orderId = row.orderId;
    setPaying(orderId);
    setSubmitted(false);
    return payment.open(async (): Promise<NewOrder> => ({
      id: orderId, amountCents: row.amountCents ?? 0, status: row.orderStatus ?? 'pending',
    }));
  };

  if (open === null || status === 'loading') return <p className="form-note">Loading…</p>;

  return (
    <>
      {!open && <p className="form-note">Consultations are not open at the moment.</p>}
      {open && !signedIn && (
        <p className="form-note"><Link href="/login">Sign in</Link> to ask a question and read the reply.</p>
      )}
      {open && signedIn && (
        <SessionForm>
          <p className="form-note" style={{ marginBottom: 20 }}>
            Ask one question; a reader replies here and in your dashboard.
            {price && (price.cents === 0
              ? ' It is free with your membership.'
              : ` A question costs ${money(price.cents)}${price.discountPercent > 0 ? ` (your member price; ${money(price.baseCents)} for everyone else)` : ''}, paid before a reader sees it.`)}
          </p>
          <div className="form-field">
            <label htmlFor="consult-question">Your question</label>
            <textarea id="consult-question" rows={4} maxLength={1000} value={question}
              onChange={(e) => setDraft({ question: e.target.value })} />
          </div>
          <button className="btn btn-primary" onClick={send} disabled={sending}>
            {sending ? 'Sending…' : 'Send question'}
          </button>
          {sent?.status === 'open' && <p className="form-note" role="status">Your question has been sent.</p>}
          {sent?.status === 'awaiting_payment' && (
            <p className="form-note" role="status">Your question is saved. Pay for it below, and a reader will see it.</p>
          )}
          {submitted && (
            <p className="form-note" role="status">Payment submitted. A reader sees your question once an admin has checked it.</p>
          )}
          {error && <p className="form-error pre-line" role="alert">{error}</p>}
        </SessionForm>
      )}
      {listError && <p className="form-error">{listError}</p>}
      {payment.error && !payment.session && <p className="form-error" role="alert">{payment.error}</p>}
      {!!rows?.length && <QuestionList rows={rows} onPay={pay} busy={payment.busy} />}
      {payment.session && paying && (
        <PaymentDialog
          product="Consultation"
          afterwards="An admin checks the payment before a reader sees your question."
          amountCents={payment.session.amountCents}
          reference={payment.session.reference}
          methods={payment.methods}
          selectedMethodId={payment.selectedMethodId}
          paymentReference={payment.reference}
          busy={payment.busy}
          error={payment.error}
          onSelect={payment.select}
          onPaymentReference={payment.setReference}
          onClose={payment.close}
          onComplete={payment.complete}
          card={{ available: payment.card.available, busy: payment.card.busy, onPay: () => { payment.card.pay(); } }}
        />
      )}
    </>
  );
}

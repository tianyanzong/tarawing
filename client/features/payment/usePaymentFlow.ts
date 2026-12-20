'use client';

import { useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { orderReference } from '@/lib/labels';
import type { NewOrder, PaymentMethod } from '@/lib/types';

export interface PaymentSession {
  orderId: string;
  amountCents: number;
  reference: string;
}

/**
 * The manual QR payment for one order: pick a method, say you paid, wait for an
 * admin. The caller says how the order is made and what to do once it is submitted.
 */
export function usePaymentFlow(onSubmitted: (session: PaymentSession) => Promise<unknown> | void) {
  const [session, setSession] = useState<PaymentSession | null>(null);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [selectedMethodId, setSelectedMethodId] = useState('');
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(fallback: string, action: () => Promise<void>) {
    setBusy(true); setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : fallback);
    } finally {
      setBusy(false);
    }
  }

  /** `makeOrder` creates the order, or finds the unpaid one, and says what it costs. */
  const open = (makeOrder: () => Promise<NewOrder>) => run('Could not open the payment dialog.', async () => {
    const [available, order] = await Promise.all([api.get<PaymentMethod[]>('/api/payment-methods'), makeOrder()]);
    setMethods(available);
    setSelectedMethodId(available[0]?.id || '');
    setReference('');
    setSession({ orderId: order.id, amountCents: order.amountCents, reference: order.reference || orderReference(order.id) });
  });

  const complete = () => {
    if (!session || !selectedMethodId) return undefined;
    return run('Could not submit the payment.', async () => {
      await api.post(`/api/orders/${session.orderId}/submit-payment`, {
        paymentMethodId: selectedMethodId,
        paymentReference: reference.trim() || undefined,
      });
      setSession(null);
      await onSubmitted(session);
    });
  };

  return {
    session, methods, selectedMethodId, select: setSelectedMethodId, reference, setReference,
    busy, error, open, complete, close: () => { setSession(null); setError(null); },
  };
}

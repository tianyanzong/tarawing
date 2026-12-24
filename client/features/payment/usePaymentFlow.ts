'use client';

import { useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { orderReference } from '@/lib/labels';
import type { NewOrder, PaymentMethod } from '@/lib/types';
import type { PaymentDialogProps } from './PaymentDialog';
import { useCardCheckout } from './useCardCheckout';

/** What the dialog says is being bought, and what follows once the payment is checked. */
interface Purchase {
  product: string;
  afterwards: string;
}

interface PaymentSession extends Purchase {
  orderId: string;
  amountCents: number;
  reference: string;
}

interface PaymentFlowOptions {
  /** A QR payment was submitted and waits for an admin. */
  onSubmitted: (order: { reference: string }) => Promise<unknown> | void;
  /** The order cost nothing and is paid already. Without this the dialog opens all the same. */
  onPaid?: () => Promise<unknown> | void;
}

/**
 * Paying for one order, whatever it is for: by QR code, which an admin checks, or
 * by card. The caller says how the order is made; `dialog` is ready to be spread
 * into PaymentDialog, and is null while there is nothing to pay.
 */
export function usePaymentFlow({ onSubmitted, onPaid }: PaymentFlowOptions) {
  const [session, setSession] = useState<PaymentSession | null>(null);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [selectedMethodId, setSelectedMethodId] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [busy, setBusy] = useState<'opening' | 'submitting' | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const card = useCardCheckout();

  async function run(step: 'opening' | 'submitting', fallback: string, action: () => Promise<void>) {
    setBusy(step); setFailure(null);
    try {
      await action();
    } catch (e) {
      setFailure(e instanceof ApiError ? e.message : fallback);
    } finally {
      setBusy(null);
    }
  }

  /** `makeOrder` creates the order, or finds the unpaid one, and says what it costs today. */
  const open = (purchase: Purchase, makeOrder: () => Promise<NewOrder>) => run(
    'opening', 'Could not open the payment dialog.', async () => {
      // The order comes last, so that none is made when the dialog cannot open.
      const [available] = await Promise.all([api.get<PaymentMethod[]>('/api/payment-methods'), card.check()]);
      const order = await makeOrder();
      if (order.status === 'paid' && onPaid) {
        await onPaid();
        return;
      }
      setMethods(available);
      setSelectedMethodId(available[0]?.id || '');
      setPaymentReference('');
      setSession({
        ...purchase, orderId: order.id, amountCents: order.amountCents, reference: order.reference || orderReference(order.id),
      });
    },
  );

  function submit() {
    if (!session || !selectedMethodId) return;
    void run('submitting', 'Could not submit the payment.', async () => {
      await api.post(`/api/orders/${session.orderId}/submit-payment`, {
        paymentMethodId: selectedMethodId,
        paymentReference: paymentReference.trim() || undefined,
      });
      setSession(null);
      await onSubmitted(session);
    });
  }

  const dialog: PaymentDialogProps | null = session && {
    product: session.product,
    afterwards: session.afterwards,
    amountCents: session.amountCents,
    reference: session.reference,
    methods,
    selectedMethodId,
    paymentReference,
    busy: busy !== null,
    error: failure || card.error,
    onSelect: setSelectedMethodId,
    onPaymentReference: setPaymentReference,
    onClose: () => { setSession(null); setFailure(null); },
    onComplete: submit,
    card: { available: card.available, busy: card.busy, onPay: () => { void card.pay(session.orderId); } },
  };

  // `error` is for the page: why the dialog did not open. Inside it, the dialog says.
  return { open, dialog, busy: busy !== null, opening: busy === 'opening', error: failure };
}

'use client';

import { useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { orderReference } from '@/lib/labels';
import type { NewOrder, PaymentMethod } from '@/lib/types';
import { useDraft } from '@/state/sessionStore';
import type { PaymentDialogProps } from './PaymentDialog';
import { useCardCheckout } from './useCardCheckout';
import { useOrderCode } from './useOrderCode';

/** What the dialog says is being bought, and what follows once the payment is checked. */
interface Purchase {
  product: string;
  afterwards: string;
  /** A membership: by card it renews at its list price. */
  renews?: boolean;
}

type Step = 'opening' | 'submitting';

interface PaymentSession extends Purchase {
  orderId: string;
  amountCents: number;
  listPriceCents: number;
  promoCode: string | null;
  reference: string;
}

interface PaymentFlowOptions {
  /** A QR payment was submitted and waits for an admin. */
  onSubmitted: (order: { reference: string }) => Promise<unknown> | void;
  /** The order cost nothing and is paid already. */
  onPaid: () => Promise<unknown> | void;
}

const priceOf = (order: NewOrder) => ({
  amountCents: order.amountCents, listPriceCents: order.listPriceCents ?? order.amountCents, promoCode: order.promoCode ?? null,
});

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
  const [busy, setBusy] = useState<Step | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const card = useCardCheckout();
  const [{ code: linkedCode }] = useDraft('promotion');
  const code = useOrderCode((order) => setSession((current) => (
    current?.orderId === order.id ? { ...current, ...priceOf(order) } : current
  )));

  async function run(step: Step, fallback: string, action: () => Promise<void>) {
    setBusy(step); setFailure(null);
    try {
      await action();
    } catch (e) {
      setFailure(e instanceof ApiError ? e.message : fallback);
      // The code may have run out while the dialog was open: show what the order costs now.
      if (step === 'submitting' && session) await code.load(session.orderId);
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
      if (order.status === 'paid') {
        await onPaid();
        return;
      }
      setMethods(available);
      setSelectedMethodId(available[0]?.id || '');
      setPaymentReference('');
      code.reset();
      setSession({
        ...purchase, orderId: order.id, ...priceOf(order), reference: order.reference || orderReference(order.id),
      });
      void code.load(order.id);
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

  function confirmFree() {
    if (!session) return;
    void run('submitting', 'Could not finish the order.', async () => {
      await api.post(`/api/orders/${session.orderId}/confirm-free`);
      setSession(null);
      await onPaid();
    });
  }

  async function payByCard() {
    if (session && !(await card.pay(session.orderId))) await code.load(session.orderId);
  }

  const dialog: PaymentDialogProps | null = session && {
    product: session.product,
    afterwards: session.afterwards,
    amountCents: session.amountCents,
    renewsAtCents: session.renews ? session.listPriceCents : null,
    discount: {
      applied: session.promoCode, linked: linkedCode, savedCents: session.listPriceCents - session.amountCents, offers: code.offers, busy: code.busy, error: code.error,
      onApply: (text) => code.apply(session.orderId, text), onRemove: () => { void code.remove(session.orderId); },
    },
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
    card: { available: card.available, busy: card.busy, onPay: () => { void payByCard(); } },
    onConfirmFree: confirmFree,
  };

  // `error` is for the page: why the dialog did not open. Inside it, the dialog says.
  return { open, dialog, busy: busy !== null, opening: busy === 'opening', error: failure };
}

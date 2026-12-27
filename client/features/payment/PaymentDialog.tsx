'use client';
import { useEffect } from 'react';
import { imageUrl } from '@/lib/api';
import { money } from '@/lib/labels';
import type { PaymentMethod } from '@/lib/types';
import DiscountCode, { type DiscountCodeProps } from './DiscountCode';

export interface PaymentDialogProps {
  /** What is being bought, named above the title. */
  product: string;
  /** What happens once an admin has checked the payment. */
  afterwards: string;
  amountCents: number;
  /** A membership paid by card: what it renews at, which a discount code does not lower. */
  renewsAtCents: number | null;
  discount: DiscountCodeProps;
  reference: string;
  methods: PaymentMethod[];
  selectedMethodId: string;
  paymentReference: string;
  busy: boolean;
  error: string | null;
  onSelect: (id: string) => void;
  onPaymentReference: (value: string) => void;
  onClose: () => void;
  onComplete: () => void;
  /** Paying by card on Stripe's page, when the site takes cards. */
  card: { available: boolean; busy: boolean; onPay: () => void };
  /** Finishes an order that a discount code made free. */
  onConfirmFree: () => void;
}

export default function PaymentDialog({
  product,
  afterwards,
  amountCents,
  renewsAtCents,
  discount,
  reference,
  methods,
  selectedMethodId,
  paymentReference,
  busy,
  error,
  onSelect,
  onPaymentReference,
  onClose,
  onComplete,
  card,
  onConfirmFree,
}: PaymentDialogProps) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const free = amountCents === 0;
  const waiting = busy || discount.busy;

  return (
    <div className="payment-dialog-backdrop" onMouseDown={(event) => {
      if (event.currentTarget === event.target) onClose();
    }}>
      <section className="payment-dialog" role="dialog" aria-modal="true" aria-labelledby="payment-dialog-title">
        <div className="payment-dialog__heading">
          <div>
            <p className="workspace-header__eyebrow">{product}</p>
            <h2 id="payment-dialog-title">Complete your payment</h2>
          </div>
          <button className="btn btn-ghost btn-compact" onClick={onClose}>Close</button>
        </div>

        <p className="payment-dialog__amount">{money(amountCents)}</p>
        <p className="payment-dialog__reference">
          Order reference: <strong>{reference}</strong>
        </p>
        <p className="form-note mb-18">
          {free ? 'There is nothing to pay. Confirm the order to finish it.' : (
            <>
              Scan a QR code and pay this amount, writing the order reference in the payment note.
              Then submit it here. {afterwards}
            </>
          )}
        </p>
        <DiscountCode {...discount} />
        {!free && card.available && renewsAtCents !== null && (
          <p className="form-note mb-18">
            {renewsAtCents !== amountCents && 'The code lowers the first payment only. '}
            Paid by card, it renews at {money(renewsAtCents)} until you cancel.
          </p>
        )}
        {error && <p className="form-error">{error}</p>}

        {!free && card.available && (
          <div className="payment-card-option">
            <button className="btn btn-primary" onClick={card.onPay} disabled={waiting || card.busy}>
              {card.busy ? 'Opening…' : 'Pay by card'}
            </button>
            <p className="form-note">You pay on Stripe&apos;s page and this is settled at once, with no admin check.{methods.length > 0 ? ' Or pay by QR code below.' : ''}</p>
          </div>
        )}

        {free ? null : methods.length === 0 ? (
          card.available ? null : <div className="payment-empty">No payment methods are currently available. Please try again later.</div>
        ) : (
          <>
            <div className="payment-method-grid">
              {methods.map((method) => (
                <label
                  key={method.id}
                  className={`payment-method-option ${selectedMethodId === method.id ? 'is-selected' : ''}`}
                >
                  <input
                    type="radio"
                    name="payment-method"
                    checked={selectedMethodId === method.id}
                    onChange={() => onSelect(method.id)}
                  />
                  <span>{method.name}</span>
                  {/* eslint-disable-next-line @next/next/no-img-element -- an uploaded QR code, which the optimizer cannot improve */}
                  <img src={imageUrl(method.qrImage)} alt={`${method.name} QR code`} />
                </label>
              ))}
            </div>
            <div className="form-field mt-16 mb-0">
              <label htmlFor="payment-reference">Payment or transaction number (optional, helps us find it)</label>
              <input
                id="payment-reference"
                maxLength={80}
                value={paymentReference}
                onChange={(event) => onPaymentReference(event.target.value)}
              />
            </div>
          </>
        )}

        <div className="payment-dialog__actions">
          {free ? (
            <button className="btn btn-primary" onClick={onConfirmFree} disabled={waiting}>
              {busy ? 'Confirming...' : 'Confirm order'}
            </button>
          ) : (
            <button
              className="btn btn-primary"
              onClick={onComplete}
              disabled={waiting || !selectedMethodId || methods.length === 0}
            >
              {busy ? 'Submitting...' : 'I have paid — submit'}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

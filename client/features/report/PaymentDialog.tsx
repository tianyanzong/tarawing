'use client';
import { useEffect } from 'react';
import { money } from '@/lib/labels';
import type { PaymentMethod } from '@/lib/types';

interface PaymentDialogProps {
  /** What is being bought, named above the title. */
  product?: string;
  /** What happens once an admin has checked the payment. */
  afterwards?: string;
  amountCents: number;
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
}

export default function PaymentDialog({
  product = 'Deep Insights report',
  afterwards = 'An admin checks the payment before your report is prepared.',
  amountCents,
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
}: PaymentDialogProps) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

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
        <p className="form-note" style={{ marginBottom: 18 }}>
          Scan a QR code and pay this amount, writing the order reference in the payment note.
          Then submit it here. {afterwards}
        </p>
        {error && <p className="form-error">{error}</p>}

        {methods.length === 0 ? (
          <div className="payment-empty">No payment methods are currently available. Please try again later.</div>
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
                  {/* eslint-disable-next-line @next/next/no-img-element -- an uploaded data: image, which the optimizer cannot improve */}
                  <img src={method.qrImage} alt={`${method.name} QR code`} />
                </label>
              ))}
            </div>
            <div className="form-field" style={{ marginTop: 16, marginBottom: 0 }}>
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
          <button
            className="btn btn-primary"
            onClick={onComplete}
            disabled={busy || !selectedMethodId || methods.length === 0}
          >
            {busy ? 'Submitting...' : 'I have paid — submit'}
          </button>
        </div>
      </section>
    </div>
  );
}

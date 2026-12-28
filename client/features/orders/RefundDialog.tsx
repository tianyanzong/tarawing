'use client';

import { useEffect, useState } from 'react';
import { ApiError } from '@/lib/api';
import { money, orderReference, productLabel } from '@/lib/labels';
import type { CustomerOrder, RefundHint } from '@/lib/types';

interface RefundDialogProps {
  order: CustomerOrder;
  hintFor: (id: string) => Promise<RefundHint | null>;
  onSend: (id: string, reason: string) => Promise<string | null>;
  onClose: () => void;
}

function ruleText(hint: RefundHint | null) {
  if (hint?.status === 'yes') return `This order fits our refund rule. ${hint.reason}`;
  if (hint?.status === 'no') {
    return `${hint.reason} We do not usually refund such an order. If something was not delivered or did not work, tell us below and we will look into it.`;
  }
  if (hint) return `${hint.reason} We will check this order. If something was not delivered or did not work, tell us below.`;
  return 'You can ask for a full refund within 7 days of paying if you have not used what you paid for. We will check this order. If something was not delivered or did not work, tell us below.';
}

export default function RefundDialog({ order, hintFor, onSend, onClose }: RefundDialogProps) {
  const [rule, setRule] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [support, setSupport] = useState<string | null>(null);

  useEffect(() => {
    let open = true;
    // Asking works without it, so a failure only leaves out what applies to this order.
    hintFor(order.id).catch(() => null).then((hint) => { if (open) setRule(ruleText(hint)); });
    return () => { open = false; };
  }, [order.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const help = await onSend(order.id, reason);
      if (help) setSupport(help); else onClose();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not send your request.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="payment-dialog-backdrop" onMouseDown={(event) => { if (event.currentTarget === event.target) onClose(); }}>
      <form onSubmit={submit} className="payment-dialog contact-dialog" role="dialog" aria-modal="true" aria-labelledby="refund-dialog-title">
        <h2 id="refund-dialog-title" className="level-title">Ask for a refund</h2>
        <p className="form-note">{orderReference(order.id)} · {productLabel(order.productCode)} · {money(order.amountCents)}</p>
        {support ? (
          <>
            <p className="mt-12">We have received your request.</p>
            <p className="pre-line mt-12">{support}</p>
            <div className="payment-dialog__actions">
              <button className="btn btn-primary" type="button" onClick={onClose}>Close</button>
            </div>
          </>
        ) : (
          <>
            <p className="mt-12 mb-20">{rule ?? 'Checking this order…'}</p>
            <div className="form-field">
              <label htmlFor="refund-reason">Reason (optional)</label>
              <textarea id="refund-reason" rows={4} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
            </div>
            <p className="form-note">A person reads every request. You can withdraw it until it is answered.</p>
            {error && <p className="form-error mt-12">{error}</p>}
            <div className="payment-dialog__actions">
              <button className="btn btn-ghost" type="button" onClick={onClose}>Cancel</button>
              <button className="btn btn-primary" type="submit" disabled={busy || !rule}>{busy ? 'Sending...' : 'Send request'}</button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { money, offerLabel } from '@/lib/labels';
import type { OrderOffer } from '@/lib/types';

export interface DiscountCodeProps {
  /** The code the order has now. */
  applied: string | null;
  /** The code of the link the customer came with, or empty. */
  linked: string;
  savedCents: number;
  offers: OrderOffer[];
  busy: boolean;
  error: string | null;
  /** Answers whether the code was taken. */
  onApply: (code: string) => Promise<boolean>;
  onRemove: () => void;
}

/** Choosing, typing and taking off a discount code, inside the payment dialog. */
export default function DiscountCode({ applied, linked, savedCents, offers, busy, error, onApply, onRemove }: DiscountCodeProps) {
  const [typed, setTyped] = useState(linked === applied ? '' : linked);
  const others = offers.filter((offer) => offer.code !== applied);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (typed.trim() && await onApply(typed.trim())) setTyped('');
  }

  return (
    <section className="discount-code" aria-label="Discount code">
      {applied && (
        <div className="discount-code__row" role="status">
          <span><strong>{applied}</strong> takes off {money(savedCents)}.</span>
          <button className="btn btn-ghost btn-compact" type="button" onClick={onRemove} disabled={busy}>Remove code</button>
        </div>
      )}
      {others.map((offer) => (
        <div className="discount-code__row" key={offer.code}>
          <span>
            <strong>{offer.own ? `Your coupon: ${offer.name}` : offer.name}</strong> · {offerLabel(offer)}, you pay {money(offer.priceCents)}
            <span className="form-note"> · {offer.code}</span>
          </span>
          <button className="btn btn-ghost btn-compact" type="button" aria-label={`Apply ${offer.code}`} disabled={busy} onClick={() => { void onApply(offer.code); }}>
            Apply
          </button>
        </div>
      ))}
      <form className="discount-code__row" onSubmit={submit}>
        <input aria-label="Discount code" placeholder="Discount code" maxLength={40} autoComplete="off" value={typed}
          onChange={(event) => setTyped(event.target.value)} />
        <button className="btn btn-ghost btn-compact" type="submit" disabled={busy || !typed.trim()}>Use code</button>
      </form>
      {typed !== '' && typed === linked && <p className="form-note mb-0">This code is from the link you opened.</p>}
      {error && <p className="form-error mt-16 mb-0" role="alert">{error}</p>}
    </section>
  );
}

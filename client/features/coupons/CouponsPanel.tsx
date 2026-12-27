'use client';

import { useState } from 'react';
import CouponTable from './CouponTable';
import InvitePanel from './InvitePanel';
import { useCoupons } from './useCoupons';

/** The Coupons tab of the dashboard. */
export default function CouponsPanel() {
  const { page, error, adding, refusal, add } = useCoupons();
  const [code, setCode] = useState('');

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (code.trim() && await add(code.trim())) setCode('');
  }

  if (!page) return error ? <p className="form-error">{error}</p> : <p className="form-note">Loading your coupons...</p>;

  return (
    <>
      <section className="panel mb-20">
        <h2 className="panel-title">Your coupons</h2>
        <p className="form-note mb-16">Choose a coupon when you pay. Only you can use yours, each once and before it ends.</p>
        {page.coupons.length > 0 ? <CouponTable coupons={page.coupons} /> : <p className="form-note">No coupons yet.</p>}
        <form className="discount-code__row mt-20" onSubmit={submit}>
          <input aria-label="Add a code you were given" placeholder="Code you were given" maxLength={40} autoComplete="off" value={code}
            onChange={(event) => setCode(event.target.value)} />
          <button className="btn btn-ghost btn-compact" type="submit" disabled={adding || !code.trim()}>{adding ? 'Adding…' : 'Add code'}</button>
        </form>
        {refusal && <p className="form-error mt-16 mb-0" role="alert">{refusal}</p>}
      </section>
      {page.invite.enabled && page.invite.code && <InvitePanel invite={page.invite} />}
    </>
  );
}

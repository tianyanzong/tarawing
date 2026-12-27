'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import CouponTable from '@/features/coupons/CouponTable';
import OfferFields from '@/features/admin/promotions/OfferFields';
import { EMPTY_OFFER, offerBody, type OfferDraft } from '@/features/admin/promotions/offer';
import { refusalText } from '@/features/admin/useMembershipSettings';
import type { AdminUser, Coupon, UserCoupons } from '@/lib/types';

/** One customer's coupons: seeing, giving and cancelling them. */
export default function CouponsDialog({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const [view, setView] = useState<UserCoupons | null>(null);
  const [offer, setOffer] = useState<OfferDraft>(EMPTY_OFFER);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const path = `/api/admin/users/${user.id}/coupons`;

  useEffect(() => {
    api.get<UserCoupons>(path, true).then(setView).catch((e) => setError(refusalText(e, 'Could not load the coupons.')));
  }, [path]);

  async function run(fallback: string, request: () => Promise<UserCoupons>) {
    setBusy(true); setError(null);
    try {
      setView(await request());
      return true;
    } catch (e) {
      setError(refusalText(e, fallback));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function give(event: React.FormEvent) {
    event.preventDefault();
    if (await run('Could not give the coupon.', () => api.post<UserCoupons>(path, offerBody(offer), true))) setOffer(EMPTY_OFFER);
  }

  function cancel(coupon: Coupon) {
    if (!confirm(`Cancel "${coupon.name}"? The customer can no longer use it.`)) return;
    void run('Could not cancel the coupon.', () => api.del<UserCoupons>(`${path}/${coupon.id}`, true));
  }

  return (
    <div className="payment-dialog-backdrop" onMouseDown={(event) => {
      if (event.currentTarget === event.target) onClose();
    }}>
      <section className="payment-dialog" role="dialog" aria-modal="true" aria-labelledby="coupons-title">
        <div className="payment-dialog__heading">
          <div>
            <p className="workspace-header__eyebrow">Coupons</p>
            <h2 id="coupons-title" className="level-title">{user.name}</h2>
            <p className="form-note">{user.email}</p>
          </div>
          <button className="btn btn-ghost btn-compact" type="button" onClick={onClose}>Close</button>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        {!view && !error && <p className="form-note">Loading…</p>}
        {view && (
          <>
            <p className="form-note mb-16">
              {view.invitedBy ? `Invited by ${view.invitedBy.email}. ` : ''}
              Friends invited: {view.invited.joined}, rewarded: {view.invited.rewarded}.
            </p>
            {view.coupons.length === 0 ? <p className="form-note mb-16">No coupons yet.</p> : (
              <CouponTable coupons={view.coupons} action={(coupon) => (
                ['running', 'scheduled', 'on_order'].includes(coupon.state)
                  ? <button className="btn btn-ghost btn-compact" disabled={busy} onClick={() => cancel(coupon)}>Cancel coupon</button> : null
              )} />
            )}
            <hr className="panel-rule" />
            <form onSubmit={give}>
              <h3 className="small-title">Give a coupon</h3>
              <OfferFields draft={offer} onChange={(patch) => setOffer((current) => ({ ...current, ...patch }))} />
              <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Give coupon'}</button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}

'use client';
import { useUserAuth } from '@/lib/auth';
import PaymentDialog from '@/features/payment/PaymentDialog';
import MembershipHistory from './MembershipHistory';
import MembershipPlans from './MembershipPlans';
import { useMembership } from './useMembership';
import { usePricingOffer } from './usePricingOffer';

/** What stays free, from the admin's free-days setting. */
function freeReportsNote(detailFreeDays: number) {
  return detailFreeDays > 0
    ? `Simple reports are free for everyone. Detailed reports are free for a new account's first ${detailFreeDays} days.`
    : 'Simple reports are free for everyone. Detailed reports are bought one by one.';
}

export default function MembershipView() {
  const { status } = useUserAuth();
  const signedIn = status === 'authenticated';
  const known = status === 'loading' ? null : signedIn;
  const { pricing, error: pricingError } = usePricingOffer(known);
  const membership = useMembership(signedIn);
  const { payment } = membership;

  if (!pricing) return <p className={pricingError ? 'form-error' : 'form-note'}>{pricingError || 'Loading…'}</p>;

  return (
    <>
      <p className="form-note" style={{ marginBottom: 20 }}>{freeReportsNote(pricing.membership.detailFreeDays)}</p>
      {membership.error && <p className="form-error" role="alert">{membership.error}</p>}
      <MembershipPlans
        offer={pricing.membership}
        status={membership.status}
        signedIn={signedIn}
        trialBusy={membership.trialBusy}
        busy={payment.busy}
        onTrial={membership.startTrial}
        onRefresh={membership.refresh}
        onBuy={membership.buy}
      />
      {payment.error && !payment.dialog && <p className="form-error" role="alert">{payment.error}</p>}
      {membership.submittedFor && (
        <p className="form-note" role="status" style={{ marginTop: 20 }}>
          Payment submitted for order {membership.submittedFor}. Your membership starts once an admin has checked the payment.
        </p>
      )}
      {pricing.cardPayments && membership.status?.source === 'purchase' && (
        <p style={{ marginTop: 20 }}>
          <button className="btn btn-ghost" onClick={membership.managePortal} disabled={membership.portalBusy}>
            {membership.portalBusy ? 'Opening…' : 'Manage card subscription'}
          </button>
        </p>
      )}
      {membership.paidReturn && (
        <p className="form-note" role="status" style={{ marginTop: 20 }}>
          Thank you. Your card payment is being confirmed; this page updates in a moment.
        </p>
      )}
      {membership.status && <MembershipHistory status={membership.status} />}
      {payment.dialog && <PaymentDialog {...payment.dialog} />}
    </>
  );
}

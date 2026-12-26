'use client';
import Link from 'next/link';
import ConfirmEmail from '@/features/account/ConfirmEmail';
import { LEVEL_NAME, discountProductLabel, money } from '@/lib/labels';
import type {
  MembershipOffer, MembershipPeriod, MembershipStatus, PaidLevel,
} from '@/lib/types';

interface MembershipPlansProps {
  offer: MembershipOffer;
  status: MembershipStatus | null;
  signedIn: boolean;
  trialBusy: boolean;
  busy: boolean;
  onTrial: () => void;
  onRefresh: () => void;
  onBuy: (level: PaidLevel, period: MembershipPeriod) => void;
}

const PAID: PaidLevel[] = ['advanced', 'vip'];

/** Words for what a level saves, from the admin's own table: nothing is written here. */
function savings(offer: MembershipOffer, level: PaidLevel) {
  const rows = offer.discounts
    .map((row) => ({ product: row.product, percent: row[level] }))
    .filter((row) => row.percent > 0);
  const free = rows.filter((row) => row.percent === 100);
  const partial = rows.filter((row) => row.percent < 100);
  const lines = partial.map((row) => `${row.percent}% off ${discountProductLabel(row.product)}`);
  if (free.length) lines.push(`Free: ${free.map((row) => discountProductLabel(row.product)).join(', ')}`);
  return lines;
}

export default function MembershipPlans({
  offer, status, signedIn, trialBusy, busy, onTrial, onRefresh, onBuy,
}: MembershipPlansProps) {
  const level = status?.level ?? 'normal';
  const trialOffered = signedIn && status && !status.trialUsed && level === 'normal';

  return (
    <>
      {signedIn && status && (
        <p className="form-note mb-20" role="status">
          {level === 'normal'
            ? 'You are on the Normal level.'
            : `${LEVEL_NAME[level]} member until ${new Date(status.endsAt ?? '').toLocaleDateString()}.`}
        </p>
      )}

      {status?.trialDaysLeft != null && (
        <p className="form-note mb-20" role="status">
          {`Your trial has ${status.trialDaysLeft} ${status.trialDaysLeft === 1 ? 'day' : 'days'} left. Choose a plan below to keep your savings.`}
        </p>
      )}

      <div className="plan-grid">
        <section className={`panel plan-card ${level === 'normal' ? 'plan-card--current' : ''}`}>
          <h2 className="heading-tarot level-title">Normal</h2>
          <p className="plan-card__price">Free</p>
          <ul className="plan-card__list">
            <li>Free simple reports</li>
            <li>
              {offer.detailFreeDays > 0
                ? `Detailed reports are free for your first ${offer.detailFreeDays} days, then bought one by one`
                : 'Detailed reports are bought one by one'}
            </li>
            <li>Deep Insights and consultations at list price</li>
          </ul>
        </section>

        {PAID.map((paid) => (
          <section key={paid} className={`panel plan-card ${level === paid ? 'plan-card--current' : ''}`}>
            <h2 className="heading-tarot level-title">{LEVEL_NAME[paid]}</h2>
            <p className="plan-card__price">{money(offer.plans[paid].yearlyCents)} a year</p>
            <p className="form-note">or {money(offer.plans[paid].monthlyCents)} a month</p>
            <ul className="plan-card__list">
              {savings(offer, paid).map((line) => <li key={line}>{line}</li>)}
            </ul>
            {signedIn ? (
              <div className="plan-card__actions">
                <button className="btn btn-primary" disabled={busy} onClick={() => onBuy(paid, 'yearly')}>
                  Buy {LEVEL_NAME[paid]}, yearly
                </button>
                <button className="btn btn-ghost" disabled={busy} onClick={() => onBuy(paid, 'monthly')}>
                  Buy {LEVEL_NAME[paid]}, monthly
                </button>
              </div>
            ) : (
              <Link href="/login" className="btn btn-primary">Sign in to buy</Link>
            )}
          </section>
        ))}
      </div>

      <div className="panel mt-24">
        <h2 className="heading-tarot level-title level-title--trial mb-8">Try {LEVEL_NAME[offer.trialLevel]} free</h2>
        <p className="form-note mb-14">
          {offer.trialDays} days of {LEVEL_NAME[offer.trialLevel]}, once for each account. No card is needed, and it ends by itself.
          It lowers the price of reports; personal readings and consultations stay at list price until you choose a plan.
        </p>
        {!signedIn && <Link href="/login" className="btn btn-ghost">Sign in to start the free trial</Link>}
        {trialOffered && status.trialNeedsEmail && <ConfirmEmail reason="to start the free trial" onCheck={onRefresh} />}
        {trialOffered && !status.trialNeedsEmail && (
          <button className="btn btn-primary" onClick={onTrial} disabled={trialBusy}>
            {trialBusy ? 'Starting…' : `Start the ${offer.trialDays}-day free trial`}
          </button>
        )}
        {signedIn && status?.trialUsed && <p className="form-note">You have used your free trial.</p>}
      </div>
    </>
  );
}

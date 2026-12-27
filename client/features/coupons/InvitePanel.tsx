'use client';

import { useState } from 'react';
import { money } from '@/lib/labels';
import type { Invitation } from '@/lib/types';

const REWARD = { waiting: 'No reward yet', rewarded: 'Coupon given', over_limit: 'Over the yearly limit' } as const;
const day = (iso: string) => new Date(iso).toLocaleDateString();

/** The customer's own invitation link, and what came of it. */
export default function InvitePanel({ invite }: { invite: Invitation }) {
  const [copied, setCopied] = useState<boolean | null>(null);
  const link = `${window.location.origin}/register?invite=${invite.code}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="panel mb-20">
      <h2 className="panel-title">Invite a friend</h2>
      <p className="form-note mb-16">
        When a friend opens an account with your link and pays for something, you get a coupon of {money(invite.rewardCents)}.
        It comes {invite.waitDays} days after their first payment, if that was not refunded; up to {invite.yearlyLimit} coupons in 12 months.
        The coupon is for your account only. We never tell you who bought what.
      </p>
      <div className="form-field">
        <label htmlFor="invite-link">Your invitation link</label>
        <input id="invite-link" readOnly value={link} onFocus={(event) => event.target.select()} />
      </div>
      <button className="btn btn-primary" onClick={copy}>{copied ? 'Copied' : 'Copy link'}</button>
      {copied === false && <p className="form-note mt-16" role="alert">Could not copy it. Select the link and copy it yourself.</p>}
      {invite.joined > 0 && (
        <>
          <p className="mt-20 mb-8">{invite.joined} joined, {invite.rewarded} rewarded</p>
          <ul className="plain-list">
            {invite.friends.map((friend, index) => (
              <li key={index} className="form-note">A friend joined {day(friend.joinedAt)} · {REWARD[friend.status]}</li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

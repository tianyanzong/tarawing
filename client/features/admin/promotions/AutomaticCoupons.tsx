'use client';

import { useState } from 'react';
import PriceInput from '@/features/admin/PriceInput';
import type { CouponTerms, PromotionSettings } from '@/lib/types';

function Terms({ id, title, note, terms, onChange, children }: {
  id: string;
  title: string;
  note: string;
  terms: CouponTerms;
  onChange: (patch: Partial<CouponTerms>) => void;
  children?: React.ReactNode;
}) {
  return (
    <div>
      <h3 className="small-title">{title}</h3>
      <p className="form-note mb-16">{note}</p>
      <label className="form-check">
        <input type="checkbox" checked={terms.enabled} onChange={(e) => onChange({ enabled: e.target.checked })} />
        Give this coupon
      </label>
      <div className="form-field">
        <span className="form-note">Amount off ($)</span>
        <PriceInput label={`${title}: amount off`} cents={terms.amountOffCents} onChange={(amountOffCents) => onChange({ amountOffCents })} />
      </div>
      <div className="form-field">
        <span className="form-note">Only for list prices from ($, 0 for any)</span>
        <PriceInput label={`${title}: smallest list price`} cents={terms.minCents} onChange={(minCents) => onChange({ minCents })} />
      </div>
      <div className="form-field">
        <label htmlFor={`${id}-months`}>Valid for (months)</label>
        <input id={`${id}-months`} type="number" min={1} max={36} value={terms.validMonths} onChange={(e) => onChange({ validMonths: Number(e.target.value) })} />
      </div>
      {children}
    </div>
  );
}

/** The coupons the site gives by itself: to a new customer, and for inviting one. */
export default function AutomaticCoupons({ settings, busy, onSave }: {
  settings: PromotionSettings;
  busy: boolean;
  onSave: (settings: PromotionSettings) => Promise<PromotionSettings | null>;
}) {
  const [draft, setDraft] = useState(settings);
  const [saved, setSaved] = useState(false);
  const change = (next: PromotionSettings) => { setSaved(false); setDraft(next); };

  return (
    <div className="panel mb-20">
      <h2 className="panel-title">Automatic coupons</h2>
      <div className="split">
        <Terms id="welcome" title="New customer" note="Given when an account is opened, for its first paid order. Used after the email is confirmed."
          terms={draft.welcome} onChange={(patch) => change({ ...draft, welcome: { ...draft.welcome, ...patch } })} />
        <Terms id="referral" title="Invitation reward" note="Given to the inviter 7 days after the friend's first payment, if it was not refunded."
          terms={draft.referral} onChange={(patch) => change({ ...draft, referral: { ...draft.referral, ...patch } })}>
          <div className="form-field">
            <label htmlFor="referral-limit">Rewards for one inviter in 12 months</label>
            <input id="referral-limit" type="number" min={1} max={10000} value={draft.referral.yearlyLimit}
              onChange={(e) => change({ ...draft, referral: { ...draft.referral, yearlyLimit: Number(e.target.value) } })} />
          </div>
        </Terms>
      </div>
      <p className="form-note mb-16">Changes are for coupons given from now on. The invitation note customers see follows them.</p>
      <div className="settings-save-row">
        <button className="btn btn-primary" disabled={busy} onClick={async () => setSaved(Boolean(await onSave(draft)))}>Save automatic coupons</button>
        {saved && <span className="form-note" role="status">Saved.</span>}
      </div>
    </div>
  );
}

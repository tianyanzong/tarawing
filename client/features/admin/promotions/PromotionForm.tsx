'use client';

import { useState } from 'react';
import type { Promotion } from '@/lib/types';
import OfferFields from './OfferFields';
import { EMPTY_OFFER, offerBody, type OfferDraft } from './offer';
import type { NewPromotion } from './usePromotions';

/** Makes one code for everybody, or a number of codes that work once each. */
export default function PromotionForm({ busy, onCreate }: { busy: boolean; onCreate: (body: NewPromotion) => Promise<Promotion | null> }) {
  const [offer, setOffer] = useState<OfferDraft>(EMPTY_OFFER);
  const [kind, setKind] = useState<'site' | 'single'>('site');
  const [code, setCode] = useState('');
  const [count, setCount] = useState(1);
  const [maxUses, setMaxUses] = useState('');
  const [oncePerUser, setOncePerUser] = useState(true);
  const [showAtCheckout, setShowAtCheckout] = useState(false);
  const [channel, setChannel] = useState('');
  const [made, setMade] = useState<Promotion | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setMade(null);
    const created = await onCreate({
      ...offerBody(offer), kind, channel: channel.trim(),
      ...(code.trim() && (kind === 'site' || count === 1) ? { code: code.trim() } : {}),
      ...(kind === 'site' ? { oncePerUser, showAtCheckout, ...(maxUses ? { maxUses: Number(maxUses) } : {}) } : { count }),
    });
    if (!created) return;
    setMade(created);
    setOffer(EMPTY_OFFER); setCode(''); setCount(1); setMaxUses(''); setChannel('');
  }

  return (
    <form className="panel mb-20" onSubmit={submit}>
      <h2 className="panel-title">New promotion</h2>
      <div className="form-row">
        <div className="form-field">
          <label htmlFor="promo-kind">Who can use it</label>
          <select id="promo-kind" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            <option value="site">Everybody: one code for the whole site</option>
            <option value="single">One person each: codes that work once</option>
          </select>
        </div>
        {kind === 'single' && (
          <div className="form-field">
            <label htmlFor="promo-count">How many codes (1 to 200)</label>
            <input id="promo-count" type="number" min={1} max={200} value={count} onChange={(e) => setCount(Number(e.target.value))} />
          </div>
        )}
        {(kind === 'site' || count === 1) && (
          <div className="form-field">
            <label htmlFor="promo-code">Code, such as XMAS5 (empty: made for you)</label>
            <input id="promo-code" maxLength={24} autoComplete="off" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
          </div>
        )}
      </div>
      <OfferFields draft={offer} onChange={(patch) => setOffer((current) => ({ ...current, ...patch }))} />
      <div className="form-row">
        <div className="form-field">
          <label htmlFor="promo-channel">Channel, to compare results (such as Instagram)</label>
          <input id="promo-channel" maxLength={60} value={channel} onChange={(e) => setChannel(e.target.value)} />
        </div>
        {kind === 'site' && (
          <div className="form-field">
            <label htmlFor="promo-max">Uses in total (empty: no limit)</label>
            <input id="promo-max" type="number" min={1} value={maxUses} onChange={(e) => setMaxUses(e.target.value)} />
          </div>
        )}
      </div>
      {kind === 'site' && (
        <>
          <label className="form-check">
            <input type="checkbox" checked={oncePerUser} onChange={(e) => setOncePerUser(e.target.checked)} />
            Each customer can use it once
          </label>
          <label className="form-check">
            <input type="checkbox" checked={showAtCheckout} onChange={(e) => setShowAtCheckout(e.target.checked)} />
            Show it when customers pay, so they can apply it with one click
          </label>
        </>
      )}
      <p className="form-note mb-16">
        A code is never added to a member discount: the customer pays the lower price. On a membership it lowers the first payment only.
        What it takes off cannot be changed later.
      </p>
      <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Create promotion'}</button>
      {made && (
        <p className="form-success mt-16 mb-0" role="status">
          {made.codes > 1 ? `${made.codes} codes were made. Open them with "Codes" below.` : `The code ${made.code} is ready.`}
        </p>
      )}
    </form>
  );
}

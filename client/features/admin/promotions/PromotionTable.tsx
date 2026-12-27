'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { refusalText } from '@/features/admin/useMembershipSettings';
import { promoLink } from '@/features/coupons/promoLink';
import { couponStateLabel, money, offerLabel, productKindsLabel } from '@/lib/labels';
import type { Promotion, PromotionCode } from '@/lib/types';
import { useCopy } from '@/lib/useCopy';
import { endOfDay } from './offer';
import type { PromotionChange } from './usePromotions';

const day = (iso: string) => new Date(iso).toLocaleDateString();

/** Copies links that bring a code along. Where the browser refuses, they are shown to be copied by hand. */
function CopyLinks({ codes, label }: { codes: string[]; label: string }) {
  const { copied, copy } = useCopy();
  const links = codes.map(promoLink).join('\n');
  if (copied === false) return <textarea aria-label={label} readOnly rows={Math.min(6, codes.length + 1)} value={links} onFocus={(event) => event.target.select()} />;
  return <button className="btn btn-ghost btn-compact" onClick={() => { void copy(links); }}>{copied ? 'Copied' : label}</button>;
}

/** The codes of one promotion, to copy and hand out. */
function Codes({ promotion, onClose }: { promotion: Promotion; onClose: () => void }) {
  const [codes, setCodes] = useState<PromotionCode[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api.get<PromotionCode[]>(`/api/admin/promotions/${promotion.id}/codes`, true)
      .then(setCodes).catch((e) => setError(refusalText(e, 'Could not load the codes.')));
  }, [promotion.id]);
  const free = (codes ?? []).filter((code) => !code.claimed && !code.used).map((code) => code.code);
  const state = (code: PromotionCode) => (code.used ? 'used' : code.claimed ? 'taken, not used' : 'free');
  return (
    <div className="panel mb-20">
      <div className="settings-section-heading">
        <h2 className="panel-title">Codes of {promotion.name}</h2>
        <button className="btn btn-ghost btn-compact" onClick={onClose}>Close codes</button>
      </div>
      {error && <p className="form-error">{error}</p>}
      {codes && (
        <div className="form-field mb-0">
          <label htmlFor="promotion-codes">{free.length} of {codes.length} still free</label>
          <textarea id="promotion-codes" readOnly rows={Math.min(12, codes.length + 1)} value={codes.map((code) => `${code.code}  ${state(code)}`).join('\n')} />
        </div>
      )}
      {free.length > 0 && <div className="table-actions mt-16"><CopyLinks codes={free} label="Copy links of free codes" /></div>}
    </div>
  );
}

function NewEnd({ promotion, busy, onSave }: { promotion: Promotion; busy: boolean; onSave: (endsAt: string) => void }) {
  const [date, setDate] = useState('');
  return (
    <div className="table-actions">
      <input type="date" aria-label={`New last day of ${promotion.name}`} value={date} onChange={(e) => setDate(e.target.value)} />
      <button className="btn btn-ghost btn-compact" disabled={busy || !date} onClick={() => onSave(endOfDay(date))}>Save day</button>
    </div>
  );
}

export default function PromotionTable({ promotions, busy, onChange }: {
  promotions: Promotion[];
  busy: boolean;
  onChange: (id: string, change: PromotionChange) => Promise<unknown>;
}) {
  const [open, setOpen] = useState<Promotion | null>(null);
  const [moving, setMoving] = useState<string | null>(null);

  function end(promotion: Promotion) {
    if (confirm(`End "${promotion.name}"? This cannot be undone. Orders that already show its price can still be paid.`)) {
      void onChange(promotion.id, { status: 'ended' });
    }
  }

  return (
    <>
      {open && <Codes key={open.id} promotion={open} onClose={() => setOpen(null)} />}
      <div className="panel mb-20">
        <h2 className="panel-title">Promotions</h2>
        {promotions.length === 0 ? <p className="form-note">No promotions yet.</p> : (
          <div className="table-scroll">
            <table className="data-table data-table--cards">
              <thead><tr><th>Promotion</th><th>Offer</th><th>Valid</th><th>Used</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {promotions.map((promotion) => (
                  <tr key={promotion.id}>
                    <td data-label="Promotion">
                      <strong>{promotion.name}</strong>
                      <div className="form-note">{promotion.codes > 1 ? `${promotion.codes} codes` : promotion.code}{promotion.channel && ` · ${promotion.channel}`}</div>
                    </td>
                    <td data-label="Offer">
                      {offerLabel(promotion)}
                      <div className="form-note">
                        {productKindsLabel(promotion.products)}{promotion.minCents > 0 && `, from ${money(promotion.minCents)}`}
                        {promotion.showAtCheckout && ', shown when paying'}
                      </div>
                    </td>
                    <td data-label="Valid">{day(promotion.startsAt)} to {day(promotion.endsAt)}</td>
                    <td data-label="Used">
                      {promotion.uses}{promotion.kind === 'single' ? ` of ${promotion.codes}` : promotion.maxUses ? ` of ${promotion.maxUses}` : ''}
                    </td>
                    <td data-label="Status"><span className={`tag ${promotion.state === 'running' ? 'tag--gold' : ''}`}>{couponStateLabel(promotion.state)}</span></td>
                    <td>
                      <div className="table-actions">
                        {promotion.kind === 'site' && promotion.state !== 'ended' && <CopyLinks codes={[promotion.code]} label="Copy link" />}
                        {promotion.kind === 'single' && <button className="btn btn-ghost btn-compact" onClick={() => setOpen(promotion)}>Codes</button>}
                        {promotion.status !== 'ended' && (
                          <>
                            {promotion.state !== 'ended' && (
                              <button className="btn btn-ghost btn-compact" disabled={busy}
                                onClick={() => onChange(promotion.id, { status: promotion.status === 'paused' ? 'active' : 'paused' })}>
                                {promotion.status === 'paused' ? 'Resume' : 'Pause'}
                              </button>
                            )}
                            <button className="btn btn-ghost btn-compact" onClick={() => setMoving(moving === promotion.id ? null : promotion.id)}>Change last day</button>
                            <button className="btn btn-ghost btn-compact" disabled={busy} onClick={() => end(promotion)}>End</button>
                          </>
                        )}
                      </div>
                      {moving === promotion.id && (
                        <NewEnd promotion={promotion} busy={busy} onSave={(endsAt) => { setMoving(null); void onChange(promotion.id, { endsAt }); }} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

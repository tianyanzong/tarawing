import PriceInput from '@/features/admin/PriceInput';
import { PRODUCT_KIND_NAME } from '@/lib/labels';
import type { ProductKind } from '@/lib/types';
import type { OfferDraft } from './offer';

const KINDS = Object.keys(PRODUCT_KIND_NAME) as ProductKind[];

/** What is taken off, for what and until when: the same for a code and for a personal coupon. */
export default function OfferFields({ draft, onChange }: { draft: OfferDraft; onChange: (patch: Partial<OfferDraft>) => void }) {
  const toggle = (kind: ProductKind) => onChange({
    products: draft.products.includes(kind) ? draft.products.filter((k) => k !== kind) : [...draft.products, kind],
  });
  return (
    <>
      <div className="form-field">
        <label htmlFor="offer-name">Name (customers see it)</label>
        <input id="offer-name" required maxLength={80} value={draft.name} onChange={(e) => onChange({ name: e.target.value })} />
      </div>
      <div className="form-row">
        <div className="form-field">
          <label htmlFor="offer-by">Takes off</label>
          <select id="offer-by" value={draft.by} onChange={(e) => onChange({ by: e.target.value as OfferDraft['by'] })}>
            <option value="amount">An amount</option>
            <option value="percent">A percentage</option>
          </select>
        </div>
        {draft.by === 'amount' ? (
          <div className="form-field">
            <span className="form-note">Amount off ($)</span>
            <PriceInput label="Amount off" cents={draft.amountCents} onChange={(amountCents) => onChange({ amountCents })} />
          </div>
        ) : (
          <div className="form-field">
            <label htmlFor="offer-percent">Percent off (20 means the customer pays 80%)</label>
            <input id="offer-percent" type="number" min={1} max={100} value={draft.percent} onChange={(e) => onChange({ percent: Number(e.target.value) })} />
          </div>
        )}
        <div className="form-field">
          <span className="form-note">Only for list prices from ($, 0 for any)</span>
          <PriceInput label="Smallest list price" cents={draft.minCents} onChange={(minCents) => onChange({ minCents })} />
        </div>
      </div>
      <fieldset className="settings-fieldset mb-18">
        <legend className="form-note mb-8">Only for these products (none ticked: for all)</legend>
        <div className="row row--wrap">
          {KINDS.map((kind) => (
            <label key={kind} className="settings-check">
              <input type="checkbox" checked={draft.products.includes(kind)} onChange={() => toggle(kind)} />
              {PRODUCT_KIND_NAME[kind]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="form-row">
        <div className="form-field">
          <label htmlFor="offer-starts">First day (empty: now)</label>
          <input id="offer-starts" type="date" value={draft.startsOn} onChange={(e) => onChange({ startsOn: e.target.value })} />
        </div>
        <div className="form-field">
          <label htmlFor="offer-ends">Last day (empty: three months)</label>
          <input id="offer-ends" type="date" value={draft.endsOn} onChange={(e) => onChange({ endsOn: e.target.value })} />
        </div>
      </div>
    </>
  );
}

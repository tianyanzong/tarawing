'use client';
import MembershipOverview from '@/features/admin/MembershipOverview';
import PriceInput from '@/features/admin/PriceInput';
import { useMembershipSettings } from '@/features/admin/useMembershipSettings';
import { LEVEL_NAME, money } from '@/lib/labels';
import type { PaidLevel } from '@/lib/types';

const PAID: PaidLevel[] = ['advanced', 'vip'];

export default function AdminMembershipPage() {
  const { view, draft, error, saved, saving, change, save } = useMembershipSettings();

  if (!view || !draft) {
    return (
      <div>
        <h1 style={{ fontSize: 28, marginBottom: 20 }}>Membership</h1>
        {error ? <p className="form-error">{error}</p> : <p className="form-note">Loading…</p>}
      </div>
    );
  }

  const discountOf = (product: string) => draft.discounts.find((row) => row.product === product)
    ?? { product, advanced: 0, vip: 0 };
  const setDiscount = (product: string, level: PaidLevel, percent: number) => change((current) => ({
    ...current,
    discounts: [
      ...current.discounts.filter((row) => row.product !== product),
      { ...discountOf(product), [level]: percent },
    ],
  }));

  return (
    <div>
      <h1 style={{ fontSize: 28, marginBottom: 8 }}>Membership</h1>
      <p className="form-note" style={{ marginBottom: 20 }}>
        Plan prices, the free trial and what each level saves. Prices of the reports themselves are set under
        Settings, Report pricing. A discount of 100 makes a product free for that level.
      </p>

      <MembershipOverview />

      <div className="panel" style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 18, marginBottom: 12 }}>Plans</h2>
        <div className="table-scroll">
          <table className="data-table data-table--cards">
            <thead><tr><th>Level</th><th>Monthly</th><th>Yearly</th></tr></thead>
            <tbody>
              {PAID.map((level) => (
                <tr key={level}>
                  <td data-label="Level">{LEVEL_NAME[level]}</td>
                  <td data-label="Monthly">
                    <span style={{ marginRight: 4 }}>$</span>
                    <PriceInput label={`${LEVEL_NAME[level]} monthly price`} cents={draft.plans[level].monthlyCents}
                      onChange={(cents) => change((c) => ({ ...c, plans: { ...c.plans, [level]: { ...c.plans[level], monthlyCents: cents } } }))} />
                  </td>
                  <td data-label="Yearly">
                    <span style={{ marginRight: 4 }}>$</span>
                    <PriceInput label={`${LEVEL_NAME[level]} yearly price`} cents={draft.plans[level].yearlyCents}
                      onChange={(cents) => change((c) => ({ ...c, plans: { ...c.plans, [level]: { ...c.plans[level], yearlyCents: cents } } }))} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel" style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 18, marginBottom: 12 }}>Free trial and consultation</h2>
        <div className="split">
          <div className="form-field">
            <label htmlFor="trial-days">Trial length in days</label>
            <input id="trial-days" type="number" inputMode="numeric" value={draft.trialDays}
              onChange={(e) => change((c) => ({ ...c, trialDays: Number(e.target.value) }))} />
          </div>
          <div className="form-field">
            <label htmlFor="trial-level">Trial level</label>
            <select id="trial-level" value={draft.trialLevel}
              onChange={(e) => change((c) => ({ ...c, trialLevel: e.target.value as PaidLevel }))}>
              {PAID.map((level) => <option key={level} value={level}>{LEVEL_NAME[level]}</option>)}
            </select>
          </div>
        </div>
        <div className="form-field">
          <label htmlFor="detail-free-days">Days a new account reads detailed reports free (0 charges at once)</label>
          <input id="detail-free-days" type="number" inputMode="numeric" value={draft.detailFreeDays}
            onChange={(e) => change((c) => ({ ...c, detailFreeDays: Number(e.target.value) }))} />
          <p className="form-note">Counted from the day the account was made. Reports opened in that time stay open.</p>
        </div>
        <div className="form-field" style={{ marginBottom: 0 }}>
          <label htmlFor="consultation-price">Consultation list price</label>
          <span style={{ marginRight: 4 }}>$</span>
          <PriceInput label="Consultation list price" cents={draft.consultationCents}
            onChange={(cents) => change((c) => ({ ...c, consultationCents: cents }))} />
        </div>
      </div>

      <div className="panel" style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 18, marginBottom: 12 }}>Discounts (percent off the list price)</h2>
        <div className="table-scroll">
          <table className="data-table data-table--cards">
            <thead><tr><th>Product</th><th>List price</th><th>Advanced</th><th>VIP</th></tr></thead>
            <tbody>
              {view.products.map((product) => {
                const row = discountOf(product.key);
                const listCents = product.key === 'consultation' ? draft.consultationCents : product.baseCents;
                // The detailed report is priced per category, so there is no one price to show.
                const priced = listCents !== null;
                return (
                  <tr key={product.key}>
                    <td data-label="Product">{product.label}</td>
                    <td data-label="List price">{priced ? money(listCents) : 'Per category'}</td>
                    {PAID.map((level) => (
                      <td key={level} data-label={LEVEL_NAME[level]}>
                        <input type="number" inputMode="numeric" style={{ width: 70 }}
                          aria-label={`${product.label}: ${LEVEL_NAME[level]} discount`}
                          value={row[level]}
                          onChange={(e) => setDiscount(product.key, level, Number(e.target.value))} />
                        {' '}%
                        {priced && <span className="form-note"> → {money(Math.max(0, Math.ceil((listCents * (100 - row[level])) / 100)))}</span>}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}
      {saved && <p className="form-success" role="status">Saved.</p>}
      <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save membership settings'}</button>
    </div>
  );
}

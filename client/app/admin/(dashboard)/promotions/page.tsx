'use client';
import ProductTabs from '@/features/admin/ProductTabs';
import AutomaticCoupons from '@/features/admin/promotions/AutomaticCoupons';
import PromotionForm from '@/features/admin/promotions/PromotionForm';
import PromotionResultsPanel from '@/features/admin/promotions/PromotionResultsPanel';
import PromotionTable from '@/features/admin/promotions/PromotionTable';
import { usePromotions } from '@/features/admin/promotions/usePromotions';

export default function AdminPromotionsPage() {
  const { view, error, busy, create, change, saveSettings } = usePromotions();
  return (
    <div>
      <ProductTabs />
      <h1 className="page-title mb-8">Promotions</h1>
      <p className="form-note mb-20">Discount codes for everybody, codes for one person each, and what they bring in. Coupons of one customer are under Users.
        A copied link opens the home page and brings the code along to the payment; <code>?promo=CODE</code> works at the end of any page address.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      {!view && !error && <p className="form-note">Loading…</p>}
      {view && (
        <>
          <PromotionForm busy={busy} onCreate={create} />
          <PromotionTable promotions={view.promotions} busy={busy} onChange={change} />
          <PromotionResultsPanel />
          <AutomaticCoupons settings={view.settings} busy={busy} onSave={saveSettings} />
        </>
      )}
    </div>
  );
}

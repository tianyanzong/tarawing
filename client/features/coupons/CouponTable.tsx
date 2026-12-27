import { couponStateLabel, money, offerLabel, productKindsLabel } from '@/lib/labels';
import type { Coupon } from '@/lib/types';

const day = (iso: string) => new Date(iso).toLocaleDateString();

/** The coupons of one person, for themselves or for an admin, who also gets `action`. */
export default function CouponTable({ coupons, action }: { coupons: Coupon[]; action?: (coupon: Coupon) => React.ReactNode }) {
  return (
    <div className="table-scroll">
      <table className="data-table data-table--cards">
        <thead><tr><th>Coupon</th><th>Worth</th><th>For</th><th>Valid until</th><th>Status</th>{action && <th></th>}</tr></thead>
        <tbody>
          {coupons.map((coupon) => (
            <tr key={coupon.id}>
              <td data-label="Coupon"><strong>{coupon.name}</strong><div className="form-note">{coupon.code}</div></td>
              <td data-label="Worth">
                {offerLabel(coupon)}
                {coupon.minCents > 0 && <div className="form-note">on {money(coupon.minCents)} or more</div>}
              </td>
              <td data-label="For">{productKindsLabel(coupon.products)}</td>
              <td data-label="Valid until">
                {day(coupon.endsAt)}
                {coupon.state === 'scheduled' && <div className="form-note">from {day(coupon.startsAt)}</div>}
              </td>
              <td data-label="Status"><span className={`tag ${coupon.state === 'running' ? 'tag--gold' : ''}`}>{couponStateLabel(coupon.state)}</span></td>
              {action && <td>{action(coupon)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

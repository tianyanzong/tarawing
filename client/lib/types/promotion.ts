// Discount codes, coupons and invitations.
import type { NewOrder } from './order';

export type ProductKind = 'detail' | 'deep_insights' | 'personal' | 'consultation' | 'membership';

/** What a code takes off: a percentage of the list price, or an amount. */
export interface Offer {
  percentOff: number | null;
  amountOffCents: number | null;
}

/** A code that makes an unpaid order cheaper. */
export interface OrderOffer extends Offer {
  code: string;
  name: string;
  /** Belongs to this customer, instead of to everybody. */
  own: boolean;
  endsAt: string;
  priceCents: number;
}

export interface OrderOffers {
  order: NewOrder;
  offers: OrderOffer[];
}

export type CouponState = 'running' | 'scheduled' | 'paused' | 'ended' | 'on_order' | 'used';

export interface Coupon extends Offer {
  id: string;
  code: string;
  name: string;
  source: 'admin' | 'welcome' | 'referral';
  minCents: number;
  products: ProductKind[] | null;
  startsAt: string;
  endsAt: string;
  createdAt: string;
  state: CouponState;
  orderId: string | null;
  usedAt: string | null;
}

export interface Invitation {
  enabled: boolean;
  code: string | null;
  rewardCents: number;
  waitDays: number;
  yearlyLimit: number;
  joined: number;
  rewarded: number;
  /** Never who they are. */
  friends: { joinedAt: string; status: 'waiting' | 'rewarded' | 'over_limit'; decidedAt: string | null }[];
}

export interface CouponPage {
  coupons: Coupon[];
  invite: Invitation;
}

/** One customer's coupons, for an admin. */
export interface UserCoupons {
  coupons: Coupon[];
  invitedBy: { id: string; name: string; email: string } | null;
  invited: { joined: number; rewarded: number };
}

export interface Promotion extends Offer {
  id: string;
  code: string;
  kind: 'site' | 'single';
  name: string;
  channel: string | null;
  minCents: number;
  products: ProductKind[] | null;
  maxUses: number | null;
  oncePerUser: boolean;
  showAtCheckout: boolean;
  startsAt: string;
  endsAt: string;
  status: 'active' | 'paused' | 'ended';
  state: 'running' | 'scheduled' | 'paused' | 'ended';
  createdAt: string;
  codes: number;
  uses: number;
}

export interface CouponTerms {
  enabled: boolean;
  amountOffCents: number;
  minCents: number;
  validMonths: number;
}

export interface PromotionSettings {
  welcome: CouponTerms;
  referral: CouponTerms & { yearlyLimit: number };
}

export interface PromotionsView {
  promotions: Promotion[];
  settings: PromotionSettings;
}

export interface PromotionCode { code: string; claimed: boolean; used: boolean }

/** The amounts are missing for an admin who may not see revenue. */
export interface ResultRow {
  channel: string | null;
  paidOrders: number;
  freeOrders: number;
  refundedOrders: number;
  receivedCents?: number;
  discountCents?: number;
  refundedCents?: number;
}

export interface PromotionResults {
  revenue: boolean;
  channels: ResultRow[];
  promotions: (ResultRow & { id: string | null; source: Coupon['source']; name: string | null })[];
}

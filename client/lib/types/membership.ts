// Memberships and prices.

export type MembershipLevel = 'normal' | 'advanced' | 'vip';

export type PaidLevel = 'advanced' | 'vip';

export type MembershipPeriod = 'monthly' | 'yearly';

export interface MembershipPlans {
  advanced: { monthlyCents: number; yearlyCents: number };
  vip: { monthlyCents: number; yearlyCents: number };
}

/** The product a discount applies to: `deep_insights_<category>` or `consultation`. */
export interface DiscountRow {
  product: string;
  advanced: number;
  vip: number;
}

/** What GET /api/pricing says about memberships, to anyone. */
export interface MembershipOffer {
  plans: MembershipPlans;
  trialDays: number;
  trialLevel: PaidLevel;
  /** Days a new account reads detailed reports free. */
  detailFreeDays: number;
  discounts: DiscountRow[];
}

export interface MembershipPeriodRecord {
  level: PaidLevel;
  source: 'purchase' | 'trial' | 'admin';
  startsAt: string;
  endsAt: string;
  current: boolean;
  cardRenewal: boolean;
}

export interface MembershipStatus {
  periods: MembershipPeriodRecord[];
  autoRenews: boolean;
  level: MembershipLevel;
  /** Whole days left of a running trial; null when none is running. */
  trialDaysLeft: number | null;
  endsAt: string | null;
  source: 'purchase' | 'trial' | 'admin' | null;
  trialUsed: boolean;
  /** The trial waits for a confirmed email address. */
  trialNeedsEmail?: boolean;
  trialDays: number;
  trialLevel: PaidLevel;
  plans: MembershipPlans;
}

export interface MemberPrice {
  key: string;
  baseCents: number;
  cents: number;
  discountPercent: number;
}

/** GET /api/pricing: the report prices by category, plus the membership offer. */
export interface PricingResponse {
  membership: MembershipOffer;
  /** True when Stripe is on and set up. */
  cardPayments?: boolean;
  member?: { level: MembershipLevel; prices: MemberPrice[] };
  [category: string]: unknown;
}

// Display names for the codes the server stores.
import { READING_CATEGORIES, readingType, type ReadingCategory } from './readingTypes';

export const typeLabel = (type: string) => readingType(type)?.name ?? type.replace(/_/g, ' ');
export const categoryLabel = (category: ReadingCategory) => READING_CATEGORIES[category];

const READING_STATUS: Record<string, string> = {
  new: 'Free report',
  detail_unpaid: 'Detailed report open',
  detail_unlocked: 'Detailed report open',
  detail_tobepaid: 'Payment being checked',
  detail_paid: 'Detailed report open',
};

export const readingStatusLabel = (status: string) => READING_STATUS[status] ?? status;

export const LEVEL_NAME = { normal: 'Normal', advanced: 'Advanced', vip: 'VIP' } as const;

/** `deep_insights_tarot` -> `Deep Insights: Tarot`; `detail` -> `detailed reports`. */
export function discountProductLabel(product: string) {
  if (product === 'consultation') return 'a consultation';
  if (product === 'detail') return 'detailed reports';
  const category = product.replace('deep_insights_', '');
  return `Deep Insights: ${category.charAt(0).toUpperCase()}${category.slice(1)}`;
}

const ORDER_STATUS: Record<string, string> = {
  pending: 'Not paid',
  detail_tobepaid: 'To verify',
  deep_insights_tobepaid: 'To verify',
  membership_tobepaid: 'To verify',
  consultation_tobepaid: 'To verify',
  paid: 'Paid',
  failed: 'Rejected',
  refunded: 'Refunded',
  cancelled: 'Cancelled',
};

export const orderStatusLabel = (status: string) => ORDER_STATUS[status] ?? status;

/** The customer says it is paid and an admin has yet to check, whatever was bought. */
export const isSubmittedOrder = (status: string) => status.endsWith('_tobepaid');

export const customerOrderStatusLabel = (status: string) => {
  if (isSubmittedOrder(status)) return 'Payment being checked';
  return status === 'failed' ? 'Payment not verified' : orderStatusLabel(status);
};

/** `deep_insights_spreads` -> `Deep Insights · spreads`. */
export function productLabel(productCode: string) {
  const plan = /^membership_(advanced|vip)_(monthly|yearly)$/.exec(productCode);
  if (plan) return `${LEVEL_NAME[plan[1] as 'advanced' | 'vip']} membership · ${plan[2]}`;
  if (productCode === 'consultation') return 'Consultation';
  const deep = productCode.startsWith('deep_insights_');
  const category = productCode.slice((deep ? 'deep_insights_' : 'detail_').length);
  return `${deep ? 'Deep Insights' : 'Detailed report'} · ${category}`;
}

export const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** The short code a customer writes on a payment; matches the server's. */
export const orderReference = (orderId: string) => `TW-${orderId.slice(-8).toUpperCase()}`;

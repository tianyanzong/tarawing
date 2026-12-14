// Display names for the codes the server stores.
const TYPE_LABEL: Record<string, string> = {
  tarot: 'Tarot card',
  playing_cards: 'Playing card',
  lenormand: 'Lenormand card',
  lenormand_pair: 'Lenormand Pair',
  holy_triangle: 'Holy Triangle',
  gypsy_cross: 'Gypsy Cross',
  hexagram: 'Hexagram Spread',
  solomon_star: 'Star of Solomon',
  seven_planets: 'Seven Planets',
  astrology_natal: 'Natal chart',
  astrology_transit: 'Transits',
  astrology_synastry: 'Synastry',
  astrology_yearly: 'Year ahead',
  personal_reading: 'Personal reading',
  astrology_relationship: 'Relationship report',
};

export const typeLabel = (type: string) => TYPE_LABEL[type] ?? type.replace(/_/g, ' ');

const READING_STATUS: Record<string, string> = {
  new: 'Free report',
  detail_unpaid: 'Detailed report open',
  detail_unlocked: 'Detailed report open',
  detail_tobepaid: 'Payment being checked',
  detail_paid: 'Detailed report open',
};

export const readingStatusLabel = (status: string) => READING_STATUS[status] ?? status;

const ORDER_STATUS: Record<string, string> = {
  pending: 'Not paid',
  detail_tobepaid: 'To verify',
  deep_insights_tobepaid: 'To verify',
  paid: 'Paid',
  failed: 'Rejected',
  refunded: 'Refunded',
};

export const orderStatusLabel = (status: string) => ORDER_STATUS[status] ?? status;

/** `deep_insights_spreads` -> `Deep Insights · spreads`. */
export function productLabel(productCode: string) {
  const deep = productCode.startsWith('deep_insights_');
  const category = productCode.slice((deep ? 'deep_insights_' : 'detail_').length);
  return `${deep ? 'Deep Insights' : 'Detailed report'} · ${category}`;
}

export const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** The short code a customer writes on a payment; matches the server's. */
export const orderReference = (orderId: string) => `TW-${orderId.slice(-8).toUpperCase()}`;

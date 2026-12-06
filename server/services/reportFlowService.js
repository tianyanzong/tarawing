'use strict';

// A reading's status records how its detailed report was opened. The detailed
// report is free; the paid statuses remain for orders made while it was not.
const DETAIL_UNPAID = 'detail_unpaid';
const DETAIL_TOBEPAID = 'detail_tobepaid';
const DETAIL_PAID = 'detail_paid';
const DEEP_INSIGHTS_TOBEPAID = 'deep_insights_tobepaid';

function detailAccessFromStatus(status) {
  return {
    accessible: [DETAIL_UNPAID, DETAIL_TOBEPAID, DETAIL_PAID, 'detail_unlocked'].includes(status),
    paid: status === DETAIL_PAID,
  };
}

function verificationStatusForTier(tier) {
  if (tier === 'detail') return DETAIL_TOBEPAID;
  if (tier === 'deep_insights') return DEEP_INSIGHTS_TOBEPAID;
  throw new Error(`Unknown report tier: ${tier}`);
}

function submittedOrderStatus(orderStatus) {
  if (orderStatus === DETAIL_TOBEPAID) return 'detail';
  if (orderStatus === DEEP_INSIGHTS_TOBEPAID) return 'deep_insights';
  return null;
}

function isSubmittedOrderStatus(orderStatus) {
  return submittedOrderStatus(orderStatus) !== null;
}

/** The short code a customer writes on a payment, and an admin looks it up by. */
function orderReference(orderId) {
  return `TW-${String(orderId).slice(-8).toUpperCase()}`;
}

module.exports = {
  DEEP_INSIGHTS_TOBEPAID,
  DETAIL_PAID,
  DETAIL_TOBEPAID,
  DETAIL_UNPAID,
  detailAccessFromStatus,
  isSubmittedOrderStatus,
  orderReference,
  submittedOrderStatus,
  verificationStatusForTier,
};

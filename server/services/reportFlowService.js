'use strict';

const {
  CONSULTATION_TOBEPAID, DEEP_INSIGHTS_TOBEPAID, DETAIL_TOBEPAID, MEMBERSHIP_TOBEPAID,
} = require('../domain/orderStatus');
const { DETAIL_OPEN_STATUSES, DETAIL_PAID, DETAIL_UNPAID } = require('../domain/detailStatus');

function detailAccessFromStatus(status) {
  return {
    accessible: DETAIL_OPEN_STATUSES.includes(status),
    paid: status === DETAIL_PAID,
  };
}

function verificationStatusForTier(tier) {
  if (tier === 'detail') return DETAIL_TOBEPAID;
  if (tier === 'deep_insights') return DEEP_INSIGHTS_TOBEPAID;
  if (tier === 'membership') return MEMBERSHIP_TOBEPAID;
  if (tier === 'consultation') return CONSULTATION_TOBEPAID;
  throw new Error(`Unknown report tier: ${tier}`);
}

function submittedOrderStatus(orderStatus) {
  if (orderStatus === DETAIL_TOBEPAID) return 'detail';
  if (orderStatus === DEEP_INSIGHTS_TOBEPAID) return 'deep_insights';
  if (orderStatus === MEMBERSHIP_TOBEPAID) return 'membership';
  if (orderStatus === CONSULTATION_TOBEPAID) return 'consultation';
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
  CONSULTATION_TOBEPAID,
  DEEP_INSIGHTS_TOBEPAID,
  MEMBERSHIP_TOBEPAID,
  DETAIL_PAID,
  DETAIL_TOBEPAID,
  DETAIL_UNPAID,
  detailAccessFromStatus,
  isSubmittedOrderStatus,
  orderReference,
  submittedOrderStatus,
  verificationStatusForTier,
};

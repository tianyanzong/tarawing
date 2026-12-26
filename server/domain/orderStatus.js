'use strict';
// The statuses an order has while the customer's payment waits for an admin.
const DETAIL_TOBEPAID = 'detail_tobepaid';
const DEEP_INSIGHTS_TOBEPAID = 'deep_insights_tobepaid';
const MEMBERSHIP_TOBEPAID = 'membership_tobepaid';
const CONSULTATION_TOBEPAID = 'consultation_tobepaid';

const SUBMITTED_STATUSES = [DETAIL_TOBEPAID, DEEP_INSIGHTS_TOBEPAID, MEMBERSHIP_TOBEPAID, CONSULTATION_TOBEPAID];
/** For SQL: `status IN ${SUBMITTED_SQL}`. The values are constants, never input. */
const SUBMITTED_SQL = `(${SUBMITTED_STATUSES.map((status) => `'${status}'`).join(',')})`;

/**
 * For SQL: a payment made on Stripe's test page, which moved no money. An order whose
 * test page was opened and that was then paid another way is a real payment.
 */
const TEST_PAYMENT_SQL = "(COALESCE(channel,'')='stripe' AND livemode IS FALSE)";

module.exports = {
  CONSULTATION_TOBEPAID, DEEP_INSIGHTS_TOBEPAID, DETAIL_TOBEPAID, MEMBERSHIP_TOBEPAID,
  SUBMITTED_SQL, TEST_PAYMENT_SQL,
};

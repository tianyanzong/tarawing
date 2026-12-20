'use strict';
// The statuses an order has while the customer's payment waits for an admin.
const DETAIL_TOBEPAID = 'detail_tobepaid';
const DEEP_INSIGHTS_TOBEPAID = 'deep_insights_tobepaid';
const MEMBERSHIP_TOBEPAID = 'membership_tobepaid';
const CONSULTATION_TOBEPAID = 'consultation_tobepaid';

const SUBMITTED_STATUSES = [DETAIL_TOBEPAID, DEEP_INSIGHTS_TOBEPAID, MEMBERSHIP_TOBEPAID, CONSULTATION_TOBEPAID];
/** For SQL: `status IN ${SUBMITTED_SQL}`. The values are constants, never input. */
const SUBMITTED_SQL = `(${SUBMITTED_STATUSES.map((status) => `'${status}'`).join(',')})`;

module.exports = {
  CONSULTATION_TOBEPAID, DEEP_INSIGHTS_TOBEPAID, DETAIL_TOBEPAID, MEMBERSHIP_TOBEPAID,
  SUBMITTED_SQL, SUBMITTED_STATUSES,
};

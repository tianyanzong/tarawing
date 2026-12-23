'use strict';
// What an account did after paying: the facts the refund rule asks about.

/** A detailed report is used once it exists; a Deep Insights report once it is published. */
const reportUsed = (database, readingId, tier) => database.one(
  `SELECT (${tier === 'deep_insights' ? 'deep_insights_report' : 'detailed_report'} IS NOT NULL) AS used
   FROM readings WHERE id=$1`,
  [readingId],
);

const consultationAnswered = (database, orderId) => database.one(
  "SELECT EXISTS (SELECT 1 FROM consultations WHERE order_id=$1 AND status='answered') AS used", [orderId],
);

/**
 * Whether the account, since this payment, has paid for something else (a
 * discounted or free-for-members purchase), or had a detailed or Deep Insights
 * report written. Free daily cards and simple reports do not count.
 */
const membershipUsedSince = (database, { userId, orderId, sinceIso }) => database.one(
  `SELECT (
     EXISTS (SELECT 1 FROM orders WHERE user_id=$1 AND id<>$2 AND status='paid' AND paid_at>$3
             AND product_code NOT LIKE 'membership\\_%')
     OR EXISTS (SELECT 1 FROM readings WHERE user_id=$1 AND updated_at>$3
                AND (detailed_report IS NOT NULL OR deep_insights_report IS NOT NULL))
   ) AS used`,
  [userId, orderId, sinceIso],
);

module.exports = { consultationAnswered, membershipUsedSince, reportUsed };

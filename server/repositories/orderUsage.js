'use strict';
// What an account did after paying: the facts the refund rule asks about.

/**
 * A detailed report is used once it exists; a Deep Insights report once it is published.
 * `unanswered_since`: when the follow-up question was asked that has no answer yet.
 */
const reportUsed = (database, readingId, tier) => database.one(
  `SELECT (${tier === 'deep_insights' ? 'deep_insights_report' : 'detailed_report'} IS NOT NULL) AS used,
     CASE WHEN followup_question IS NOT NULL AND followup_answer IS NULL THEN followup_asked_at END AS unanswered_since
   FROM readings WHERE id=$1`,
  [readingId],
);

const consultationAnswered = (database, orderId) => database.one(
  "SELECT EXISTS (SELECT 1 FROM consultations WHERE order_id=$1 AND status='answered') AS used", [orderId],
);

/**
 * What the account did with a membership since this payment. `used`: it paid for
 * something else (a discounted or free-for-members purchase), or opened a detailed
 * report that its level made free. `unknown`: a report opened free before the reason
 * was recorded has changed since, so it may have been opened then. Free daily cards,
 * simple reports, a new account's free reports and a report ordered earlier do not count.
 */
const membershipUseSince = (database, { userId, orderId, sinceIso }) => database.one(
  `SELECT (
     EXISTS (SELECT 1 FROM orders WHERE user_id=$1 AND id<>$2 AND status='paid' AND paid_at>$3
             AND product_code NOT LIKE 'membership\\_%')
     OR EXISTS (SELECT 1 FROM readings WHERE user_id=$1 AND detail_free_by='member' AND detail_opened_at>$3)
   ) AS used,
   EXISTS (SELECT 1 FROM readings WHERE user_id=$1 AND updated_at>$3 AND status='detail_unpaid'
           AND detailed_report IS NOT NULL AND detail_opened_at IS NULL) AS unknown`,
  [userId, orderId, sinceIso],
);

module.exports = { consultationAnswered, membershipUseSince, reportUsed };

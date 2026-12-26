'use strict';
// A membership row is one period. `ends_at > now` means it is running.

const { TEST_PAYMENT_SQL } = require('../domain/orderStatus');

const RANK = "CASE level WHEN 'vip' THEN 2 WHEN 'advanced' THEN 1 ELSE 0 END";

function insert(database, {
  id, userId, level, source, startsAt, endsAt, orderId = null, at,
}) {
  return database.run(
    `INSERT INTO memberships (id,user_id,level,source,starts_at,ends_at,order_id,created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [id, userId, level, source, startsAt, endsAt, orderId, at],
  );
}

const listForUser = (database, userId) => database.all(
  'SELECT * FROM memberships WHERE user_id=$1 ORDER BY starts_at DESC, id', [userId],
);

/** The customer's periods, newest first, each saying whether a card subscription renews it. */
const listWithRenewal = (database, userId, limit = 20) => database.all(
  `SELECT m.*, (o.stripe_subscription_id IS NOT NULL) AS card_renewal
   FROM memberships m LEFT JOIN orders o ON o.id=m.order_id
   WHERE m.user_id=$1 ORDER BY m.starts_at DESC, m.id LIMIT $2`,
  [userId, limit],
);

/**
 * The period in force at `atIso`; the higher level wins when two overlap. `trial_only`
 * says that it is a trial and nothing was bought or given, for now or for after it.
 */
const activeFor = (database, userId, atIso) => database.one(
  `SELECT m.*, (m.source='trial' AND NOT EXISTS (
     SELECT 1 FROM memberships o WHERE o.user_id=m.user_id AND o.source<>'trial' AND o.ends_at>$2
   )) AS trial_only
   FROM memberships m WHERE user_id=$1 AND starts_at<=$2 AND ends_at>$2
   ORDER BY ${RANK} DESC, ends_at DESC LIMIT 1`,
  [userId, atIso],
);

/** Where a renewal of this level begins: the end of what is already bought, else now. */
async function latestEnd(database, userId, level, atIso) {
  const row = await database.one(
    'SELECT MAX(ends_at) AS ends_at FROM memberships WHERE user_id=$1 AND level=$2 AND ends_at>$3',
    [userId, level, atIso],
  );
  return row?.ends_at || atIso;
}

const hasTrial = (database, userId) => database.one(
  "SELECT 1 AS used FROM memberships WHERE user_id=$1 AND source='trial'", [userId],
);

/** Ends only the period an order bought; `rowCount` says whether anything was running. */
const endByOrder = (database, orderId, atIso) => database.run(
  `UPDATE memberships SET ends_at=$1, expired_notified_at=COALESCE(expired_notified_at,$1)
   WHERE order_id=$2 AND ends_at>$1`,
  [atIso, orderId],
);

/**
 * Running periods that end soon, with no later period behind them. A card
 * subscription renews itself, so it is told about payments, not about its end.
 */
const dueForReminder = (database, fromIso, toIso, trialToIso = toIso) => database.all(
  `SELECT m.* FROM memberships m
   WHERE m.reminded_at IS NULL AND m.starts_at<=$1 AND m.ends_at>$1
     AND m.ends_at<=CASE WHEN m.source='trial' THEN $3::text ELSE $2::text END
     AND NOT EXISTS (SELECT 1 FROM memberships n WHERE n.user_id=m.user_id AND n.id<>m.id AND n.ends_at>m.ends_at)
     AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.id=m.order_id AND o.stripe_subscription_id IS NOT NULL)`,
  [fromIso, toIso, trialToIso],
);
const markReminded = (database, membershipId, atIso) => database.run(
  'UPDATE memberships SET reminded_at=$1 WHERE id=$2 AND reminded_at IS NULL', [atIso, membershipId],
);

/** Periods that have ended and whose end nobody has been told about. */
const dueForExpiry = (database, atIso) => database.all(
  'SELECT * FROM memberships WHERE ends_at<=$1 AND expired_notified_at IS NULL', [atIso],
);
const markExpired = (database, membershipId, atIso) => database.run(
  'UPDATE memberships SET expired_notified_at=$1 WHERE id=$2 AND expired_notified_at IS NULL', [atIso, membershipId],
);

/** Members now: each account counts once, at its highest running level. */
const countMembersByLevel = (database, atIso) => database.all(
  `SELECT level, COUNT(*)::int AS c FROM (
     SELECT DISTINCT ON (user_id) user_id, level FROM memberships
     WHERE starts_at<=$1 AND ends_at>$1 ORDER BY user_id, ${RANK} DESC
   ) t GROUP BY level`,
  [atIso],
);
const countActiveTrials = (database, atIso) => database.one(
  "SELECT COUNT(*)::int AS c FROM memberships WHERE source='trial' AND starts_at<=$1 AND ends_at>$1", [atIso],
);
const countTrialsStarted = (database, sinceIso) => database.one(
  "SELECT COUNT(*)::int AS c FROM memberships WHERE source='trial' AND created_at>=$1", [sinceIso],
);
/** Accounts that bought a membership after having had the trial. */
const countTrialBuyers = (database) => database.one(
  `SELECT COUNT(DISTINCT t.user_id)::int AS c FROM memberships t
   JOIN memberships p ON p.user_id=t.user_id AND p.source='purchase' AND p.created_at>=t.created_at
   WHERE t.source='trial'`,
);
/** The latest trials with who had them and whether that account bought afterwards. */
const recentTrials = (database, limit = 20) => database.all(
  `SELECT m.id, u.name, u.email, m.starts_at, m.ends_at,
          EXISTS (SELECT 1 FROM memberships p
                  WHERE p.user_id=m.user_id AND p.source='purchase' AND p.created_at>=m.created_at) AS bought
   FROM memberships m JOIN users u ON u.id=m.user_id
   WHERE m.source='trial' ORDER BY m.starts_at DESC, m.id LIMIT $1`,
  [limit],
);
/** Paid orders since a day, by kind of product, free ones and test payments left out. */
const paidSince = (database, sinceIso) => database.all(
  `SELECT CASE WHEN LEFT(product_code,11)='membership_' THEN 'membership'
               WHEN LEFT(product_code,7)='detail_' THEN 'detail'
               WHEN LEFT(product_code,14)='deep_insights_' THEN 'deepInsights'
               ELSE 'consultation' END AS kind,
          COUNT(*)::int AS orders, COALESCE(SUM(amount_cents),0)::int AS cents
   FROM orders WHERE status='paid' AND NOT ${TEST_PAYMENT_SQL} AND amount_cents>0 AND paid_at>=$1 GROUP BY 1`,
  [sinceIso],
);

module.exports = {
  activeFor, countActiveTrials, countMembersByLevel, countTrialBuyers, countTrialsStarted, dueForExpiry,
  dueForReminder, endByOrder, hasTrial, insert, latestEnd, listForUser, listWithRenewal, markExpired,
  markReminded, paidSince, recentTrials,
};

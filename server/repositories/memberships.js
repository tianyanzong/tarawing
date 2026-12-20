'use strict';
// A membership row is one period. `ends_at > now` means it is running.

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

/** The period in force at `atIso`; the higher level wins when two overlap. */
const activeFor = (database, userId, atIso) => database.one(
  `SELECT * FROM memberships WHERE user_id=$1 AND starts_at<=$2 AND ends_at>$2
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

/** Running periods that end soon, with no later period behind them. */
const dueForReminder = (database, fromIso, toIso) => database.all(
  `SELECT m.* FROM memberships m
   WHERE m.reminded_at IS NULL AND m.starts_at<=$1 AND m.ends_at>$1 AND m.ends_at<=$2
     AND NOT EXISTS (SELECT 1 FROM memberships n WHERE n.user_id=m.user_id AND n.id<>m.id AND n.ends_at>m.ends_at)`,
  [fromIso, toIso],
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

module.exports = {
  activeFor, dueForExpiry, dueForReminder, endByOrder, hasTrial, insert, latestEnd, listForUser,
  markExpired, markReminded,
};

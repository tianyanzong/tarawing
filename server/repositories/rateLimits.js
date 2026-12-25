'use strict';
// Attempt counters shared by every API process and kept across restarts.

/**
 * Counts one attempt and returns how many there have been in the current window.
 * One statement, so concurrent requests are counted one after the other. A window
 * that has run out starts again at 1.
 */
const hit = (database, key, windowMs, nowMs) => database.one(
  `INSERT INTO rate_limit_buckets (key, count, reset_at) VALUES ($1, 1, $2)
   ON CONFLICT (key) DO UPDATE SET
     count = CASE WHEN rate_limit_buckets.reset_at <= $3 THEN 1 ELSE rate_limit_buckets.count + 1 END,
     reset_at = CASE WHEN rate_limit_buckets.reset_at <= $3 THEN $2 ELSE rate_limit_buckets.reset_at END
   RETURNING count`,
  [key, nowMs + windowMs, nowMs],
);

/** How many attempts the window still running has seen. */
async function used(database, key, nowMs) {
  const row = await database.one('SELECT count FROM rate_limit_buckets WHERE key=$1 AND reset_at > $2', [key, nowMs]);
  return row?.count || 0;
}

const purgeExpired = (database, nowMs) => database.run(
  'DELETE FROM rate_limit_buckets WHERE reset_at <= $1', [nowMs],
);

const remove = (database, key) => database.run('DELETE FROM rate_limit_buckets WHERE key=$1', [key]);

module.exports = { hit, remove, purgeExpired, used };

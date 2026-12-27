'use strict';

function insertAdminAction(database, { id, admin, action, target, meta, at }) {
  return database.run(
    `INSERT INTO audit_logs (id,admin_id,admin_name,action,target,meta,created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [id, admin?.id || null, admin?.username || null, action, target, JSON.stringify(meta), at],
  );
}

const listRecent = (database) => database.all('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 200');

/** Filtered monitor view. Only fixed column names are placed in the SQL text. */
function search(database, { from, to, eventType, limit }) {
  const where = [];
  const params = [];
  if (from) {
    params.push(from);
    where.push(`created_at >= $${params.length}`);
  }
  if (to) {
    params.push(to);
    where.push(`created_at < $${params.length}`);
  }
  if (eventType) {
    params.push(eventType);
    where.push(`action = $${params.length}`);
  }
  params.push(limit);
  return database.all(
    `SELECT id,admin_id,admin_name,action,target,meta,created_at
     FROM audit_logs
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY created_at DESC
     LIMIT $${params.length}`,
    params,
  );
}

/** Steps through the index from one kind to the next: DISTINCT would read every row of a log that only grows. */
const listEventTypes = (database) => database.all(
  `WITH RECURSIVE kinds AS (
     SELECT MIN(action) AS action FROM audit_logs
     UNION ALL
     SELECT (SELECT MIN(action) FROM audit_logs WHERE action>kinds.action) FROM kinds WHERE kinds.action IS NOT NULL
   ) SELECT action FROM kinds WHERE action IS NOT NULL ORDER BY action`,
);

const lastOf = (database, action) => database.one(
  'SELECT created_at FROM audit_logs WHERE action=$1 ORDER BY created_at DESC LIMIT 1', [action],
);

/** Failed AI reports, failed emails (not the one-off SMTP test) and payments that need a person, since a time. */
const countFailuresSince = (database, sinceIso) => database.one(
  `SELECT
     COUNT(*) FILTER (WHERE action='ai.generation.error')::int AS ai,
     COUNT(*) FILTER (WHERE action LIKE 'email.%.error' AND action<>'email.smtp_test.error')::int AS email,
     COUNT(*) FILTER (WHERE action LIKE 'payment.%.error' OR action='stripe.dispute')::int AS payment
   FROM audit_logs WHERE created_at>=$1`,
  [sinceIso],
);

/** Never what was done about money: payments, orders, memberships, Stripe, and where payments go. */
const deleteBefore = (database, beforeIso) => database.run(
  `DELETE FROM audit_logs WHERE created_at<$1 AND action<>'settings.sensitive_change'
     AND SPLIT_PART(action,'.',1) NOT IN ('payment','order','membership','stripe')`,
  [beforeIso],
);

module.exports = { countFailuresSince, deleteBefore, insertAdminAction, lastOf, listEventTypes, listRecent, search };

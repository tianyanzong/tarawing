'use strict';

const { DETAIL_OPEN_SQL } = require('../domain/detailStatus');
const { SUBMITTED_SQL, TEST_PAYMENT_SQL } = require('../domain/orderStatus');
const { buildPage } = require('../utils/pagination');

// The clock as the stored text: the same shape as `new Date().toISOString()`.
const NOW_SQL = "to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.MS\"Z\"')";

async function queryPage(database, {
  select,
  from,
  where = [],
  params = [],
  limit,
  cursor,
  cursorPrefix = '',
  oldestFirst = false,
}) {
  const queryParams = [...params];
  const clauses = [...where];
  const createdAt = `${cursorPrefix}created_at`;
  const id = `${cursorPrefix}id`;

  if (cursor) {
    queryParams.push(cursor.createdAt, cursor.id);
    clauses.push(`(${createdAt},${id}) ${oldestFirst ? '>' : '<'} ($${queryParams.length - 1},$${queryParams.length})`);
  }

  const direction = oldestFirst ? 'ASC' : 'DESC';
  queryParams.push(limit + 1);
  const rows = await database.all(
    `SELECT ${select}
     FROM ${from}
     ${clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''}
     ORDER BY ${createdAt} ${direction},${id} ${direction}
     LIMIT $${queryParams.length}`,
    queryParams,
  );

  return buildPage(rows, limit);
}

/** A LIKE pattern that finds the text as it is written. */
const containing = (text) => `%${text.replace(/[\\%_]/g, '\\$&')}%`;

/**
 * The report texts of a reading that its owner may read now, as `buildReadingView` shows
 * them: a detailed report once it is open, Deep Insights while its newest order is paid.
 * Never a draft.
 */
const reportContains = (n) => {
  const has = (columns) => columns.map((column) => `COALESCE(${column},'') ILIKE ${n} ESCAPE '\\'`).join(' OR ');
  return `(${has(['simple_report'])}
    OR (status IN ${DETAIL_OPEN_SQL} AND ${has(['detailed_report'])})
    OR ((${has(['deep_insights_report', 'followup_question', 'followup_answer'])})
      AND (SELECT o.status FROM orders o WHERE o.reading_id=readings.id AND o.product_code LIKE 'deep_insights%'
           ORDER BY o.created_at DESC LIMIT 1)='paid'))`;
};

/** `from` is the first moment that counts and `to` the first that no longer does, as stored times. */
function listUserReadings(database, userId, limit, cursor = null, { q, type, from, to } = {}) {
  const where = ['user_id=$1'];
  const params = [userId];
  const narrow = (value, clause) => {
    if (!value) return;
    params.push(value);
    where.push(clause(`$${params.length}`));
  };
  // A reading whose question does not show why it is there says so: the note first, then the reports.
  let foundInNote = 'false';
  let foundInReport = 'false';
  narrow(q && containing(q), (n) => {
    const inNote = `COALESCE(outcome_note,'') ILIKE ${n} ESCAPE '\\'`;
    const inQuestion = `COALESCE(question,'') ILIKE ${n} ESCAPE '\\'`;
    foundInNote = `(${inNote} AND NOT ${inQuestion})`;
    foundInReport = `(NOT ${inQuestion} AND NOT ${inNote})`;
    return `(${inQuestion} OR ${inNote} OR ${reportContains(n)})`;
  });
  narrow(type, (n) => `type=${n}`);
  narrow(from, (n) => `created_at>=${n}`);
  narrow(to, (n) => `created_at<${n}`);
  return queryPage(database, {
    select: `id,type,question,status,(detailed_report IS NOT NULL) AS detailed_report_ready,
      (deep_insights_report IS NOT NULL) AS deep_insights_ready,${foundInNote} AS found_in_note,
      ${foundInReport} AS found_in_report,created_at`,
    from: 'readings',
    where,
    params,
    limit,
    cursor,
  });
}

function listUserOrders(database, userId, limit, cursor = null) {
  return queryPage(database, {
    select: '*',
    from: 'orders',
    where: ['user_id=$1', 'deleted=false'],
    params: [userId],
    limit,
    cursor,
  });
}

function listAdminUsers(database, { q = '', limit, cursor = null }) {
  return queryPage(database, {
    select: `id,name,email,role,last_active,created_at,
      COALESCE((SELECT m.level FROM memberships m WHERE m.user_id=users.id AND m.starts_at<=${NOW_SQL} AND m.ends_at>${NOW_SQL}
        ORDER BY CASE m.level WHEN 'vip' THEN 2 ELSE 1 END DESC LIMIT 1), 'normal') AS membership_level,
      (SELECT MAX(m.ends_at) FROM memberships m WHERE m.user_id=users.id AND m.starts_at<=${NOW_SQL} AND m.ends_at>${NOW_SQL}) AS membership_ends_at`,
    from: 'users',
    where: ["(name ILIKE $1 ESCAPE '\\' OR email ILIKE $1 ESCAPE '\\')"],
    params: [containing(q)],
    limit,
    cursor,
  });
}

/**
 * `removed` lists the soft-deleted orders instead of the live ones. The status
 * `to_verify` is every submitted payment; `q` matches an email, an order
 * reference or the customer's own payment reference.
 */
function listAdminOrders(database, { status = '', removed = false, q = '', limit, cursor = null }) {
  const where = [removed ? 'o.deleted=true' : 'o.deleted=false'];
  const params = [];
  const requested = status === 'refund_requested';
  if (status === 'to_verify') {
    where.push(`o.status IN ${SUBMITTED_SQL}`);
  } else if (requested) {
    where.push("EXISTS (SELECT 1 FROM refund_requests q WHERE q.order_id=o.id AND q.status='open')");
  } else if (status) {
    params.push(status);
    where.push(`o.status=$${params.length}`);
  }
  if (q) {
    params.push(containing(q.replace(/^TW-/i, '')));
    const n = `$${params.length}`;
    where.push(`(u.email ILIKE ${n} ESCAPE '\\' OR RIGHT(o.id,8) ILIKE ${n} ESCAPE '\\' OR o.payment_reference ILIKE ${n} ESCAPE '\\')`);
  }

  return queryPage(database, {
    select: `o.*,u.email AS user_email,${TEST_PAYMENT_SQL} AS test_payment`,
    from: 'orders o LEFT JOIN users u ON u.id=o.user_id',
    where,
    params,
    limit,
    cursor,
    cursorPrefix: 'o.',
    // Whoever has waited longest is answered first.
    oldestFirst: requested,
  });
}

/**
 * `q` matches the question or the follow-up, the customer's name or email, the staff notes
 * or the reading's number. Not the reports: that would read every text of every reading.
 * Nor the customer's own note, which staff do not see.
 */
function listAdminReadings(database, { type = '', q = '', limit, cursor = null }) {
  const where = [];
  const params = [];
  if (type) {
    params.push(type);
    where.push(`r.type=$${params.length}`);
  }
  if (q) {
    params.push(containing(q));
    const columns = ['r.question', 'r.followup_question', 'u.name', 'u.email', 'r.admin_notes', 'r.id'];
    where.push(`(${columns.map((column) => `${column} ILIKE $${params.length} ESCAPE '\\'`).join(' OR ')})`);
  }

  return queryPage(database, {
    select: 'r.id,r.user_id,r.type,r.question,r.status,r.created_at,u.email AS user_email',
    from: 'readings r LEFT JOIN users u ON u.id=r.user_id',
    where,
    params,
    limit,
    cursor,
    cursorPrefix: 'r.',
  });
}

module.exports = {
  listAdminOrders,
  listAdminReadings,
  listAdminUsers,
  listUserOrders,
  listUserReadings,
};

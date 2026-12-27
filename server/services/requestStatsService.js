'use strict';
// Counts requests, errors (5xx) and slow answers for each route. The counts are kept in
// memory and written once a minute, so counting costs a request nothing. When too many
// fail or are slow, the admin is told, once in six hours for each trouble.
const { db, now } = require('../db');
const { QUIET_MS, SLOW_MS, WINDOW_MS, totalOf, troublesIn } = require('../domain/requestHealth');
const auditLogsRepo = require('../repositories/auditLogs');
const requestStatsRepo = require('../repositories/requestStats');
const { logger } = require('../utils/logger');
const { recordAuditEvent } = require('./auditService');
const { emailAdmin } = require('./paymentNoticeService');

const HOUR_MS = 3600 * 1000;
const WORST_ROUTES = 20;
const NAMED_IN_NOTICE = 5;

let counting = new Map(); // route -> counts not written yet
let recent = []; // what was written in the last ten minutes: { at, rows }

const hourOf = (iso) => iso.slice(0, 13);
const hourAgo = (iso, hours) => hourOf(new Date(Date.parse(iso) - hours * HOUR_MS).toISOString());

function count(into, row) {
  const sum = into.get(row.route) || { route: row.route, requests: 0, errors: 0, slow: 0, total_ms: 0, max_ms: 0 };
  for (const key of ['requests', 'errors', 'slow', 'total_ms']) sum[key] += row[key];
  sum.max_ms = Math.max(sum.max_ms, row.max_ms);
  into.set(row.route, sum);
}

/** `route` as the code writes it, with its method; never an address somebody asked for. */
function record({ route, status, ms }) {
  count(counting, {
    route, requests: 1, errors: status >= 500 ? 1 : 0, slow: ms >= SLOW_MS ? 1 : 0, total_ms: Math.round(ms), max_ms: Math.round(ms),
  });
}

/** Writes what was counted. If that fails it is counted again with the next lot. */
async function flush(at = now()) {
  const rows = [...counting.values()];
  counting = new Map();
  if (rows.length) {
    try {
      await requestStatsRepo.add(db, hourOf(at), rows);
    } catch (err) {
      for (const row of rows) count(counting, row);
      throw err;
    }
    recent.push({ at: Date.parse(at), rows });
  }
  recent = recent.filter((lot) => lot.at > Date.parse(at) - WINDOW_MS);
}

const NOTICES = {
  errors: { event: 'site.errors.error', subject: 'Many requests are failing', words: 'failed with a server error' },
  slow: { event: 'site.slow.error', subject: 'The site is answering slowly', words: `took ${SLOW_MS / 1000} seconds or longer` },
};

async function tell(kind, total, rows, at) {
  const { event, subject, words } = NOTICES[kind];
  const last = await auditLogsRepo.lastOf(db, event);
  if (last && Date.parse(last.created_at) > Date.parse(at) - QUIET_MS) return;
  const message = `${total[kind]} of ${total.requests} requests in the last ${WINDOW_MS / 60000} minutes ${words}.`;
  const worst = rows.filter((row) => row[kind] > 0).sort((a, b) => b[kind] - a[kind]).slice(0, NAMED_IN_NOTICE);
  await db.tx(async (tx) => {
    await recordAuditEvent(tx, { eventType: event, message, level: 'error', metadata: total });
    await emailAdmin(tx, {
      subject, lines: [message, ...worst.map((row) => `${row.route}: ${row[kind]} of ${row.requests}`)], path: '/admin/monitor',
    });
  });
}

/** Looks at the last ten minutes. */
async function judge(at = now()) {
  const routes = new Map();
  for (const lot of recent) for (const row of lot.rows) count(routes, row);
  const rows = [...routes.values()];
  const total = totalOf(rows);
  for (const kind of troublesIn(total)) await tell(kind, total, rows, at);
}

/** Every minute. Failing is logged, never thrown: the counts wait for the next time. */
async function keepQuietly() {
  try {
    await flush();
    await judge();
  } catch (err) {
    logger.error('Could not keep the request counts', { err });
  }
}

/** The last `days` days, by whole hours, with the routes that had trouble. */
async function getRequestStats(days, at = now()) {
  const from = hourAgo(at, days * 24);
  const [total, routes] = await Promise.all([
    requestStatsRepo.totalSince(db, from), requestStatsRepo.troubledSince(db, from, WORST_ROUTES),
  ]);
  return { days, slowMs: SLOW_MS, total, routes };
}

const totalOfLastDay = (at) => requestStatsRepo.totalSince(db, hourAgo(at, 24));

module.exports = { flush, getRequestStats, judge, keepQuietly, record, totalOfLastDay };

'use strict';
// Tells the admin about paid reports whose promised three days are running out.
// Each order is told of once; the overview and the queue keep showing it until it is published.
const { db, now } = require('../db');
const ordersRepo = require('../repositories/orders');
const { dueLimits, dueStatus, reportDueAt } = require('../domain/reportDue');
const { logger } = require('../utils/logger');
const { emailAdmin } = require('./paymentNoticeService');

const minuteOf = (iso) => `${iso.slice(0, 16).replace('T', ' ')} UTC`;

function lineFor(row, at) {
  const due = `due ${minuteOf(reportDueAt(row.paid_at))}${dueStatus(row.paid_at, at) === 'overdue' ? ' (overdue)' : ''}`;
  return `Reading ${row.reading_id} (${row.type}): ${due}, ${row.has_draft ? 'a draft is waiting to be checked' : 'not written yet'}.`;
}

/** One email for all that came due since the last look. */
async function remind(at = now()) {
  await db.tx(async (tx) => {
    const rows = await ordersRepo.lockReportsToRemind(tx, dueLimits(at).soon);
    if (!rows.length) return;
    const queued = await emailAdmin(tx, {
      subject: rows.length === 1 ? 'A paid report must be ready soon' : `${rows.length} paid reports must be ready soon`,
      lines: rows.map((row) => lineFor(row, at)),
      path: '/admin/deep-insights',
    });
    // While the site cannot send email nobody was told, so it is still to do.
    if (queued) await ordersRepo.markReportsReminded(tx, rows.map((row) => row.order_id), at);
  });
}

async function remindQuietly() {
  try {
    await remind();
  } catch (err) {
    logger.error('Could not look for reports that are due', { err });
  }
}

module.exports = { remind, remindQuietly };

'use strict';
// Tells the admin about paid reports whose promised three days are running out.
// Each is told of when a day is left and once more when it is overdue; the overview and the queue
// keep showing it until it is published.
const { db, now } = require('../db');
const ordersRepo = require('../repositories/orders');
const { dueLimits, dueStatus, needsTelling, reportDueAt } = require('../domain/reportDue');
const { logger } = require('../utils/logger');
const { emailAdmin } = require('./paymentNoticeService');

const minuteOf = (iso) => `${iso.slice(0, 16).replace('T', ' ')} UTC`;

const isOverdue = (row, at) => dueStatus(row.paid_at, at) === 'overdue';

function subjectFor(rows, at) {
  const overdue = rows.filter((row) => isOverdue(row, at)).length;
  if (rows.length === 1) return overdue ? 'A paid report is overdue' : 'A paid report must be ready soon';
  if (!overdue) return `${rows.length} paid reports must be ready soon`;
  if (overdue === rows.length) return `${rows.length} paid reports are overdue`;
  return `${rows.length} paid reports need you, ${overdue} ${overdue === 1 ? 'is' : 'are'} overdue`;
}

function lineFor(row, at) {
  const due = `due ${minuteOf(reportDueAt(row.paid_at))}${isOverdue(row, at) ? ' (overdue)' : ''}`;
  return `Reading ${row.reading_id} (${row.type}): ${due}, ${row.has_draft ? 'a draft is waiting to be checked' : 'not written yet'}.`;
}

/** One email for all that came due, or became overdue, since the last look. */
async function remind(at = now()) {
  await db.tx(async (tx) => {
    const waiting = await ordersRepo.lockReportsToRemind(tx, dueLimits(at));
    const rows = waiting.filter((row) => needsTelling({ paidAt: row.paid_at, toldAt: row.report_reminded_at }, at));
    if (!rows.length) return;
    const queued = await emailAdmin(tx, {
      subject: subjectFor(rows, at),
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

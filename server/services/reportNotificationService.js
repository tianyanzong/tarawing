'use strict';
const { id, now } = require('../db');
const notificationsRepo = require('../repositories/notifications');
const readingsRepo = require('../repositories/readings');
const { logger } = require('../utils/logger');
const { queueEmail } = require('./mailJobs');

/** In-app notice plus optional email. A mail failure never blocks report access. */
async function notifyReportReady(database, readingId, userId, reportTier) {
  if (!userId) return;
  const reading = await readingsRepo.findAccess(database, readingId);
  if (!reading) return;

  const label = reportTier === 'deep_insights' ? 'Deep Insights report' : 'Detailed report';
  await notificationsRepo.insertNotification(database, {
    id: id('ntf'), userId, type: 'report', message: `Your ${label} is ready.`, at: now(),
  });
  await queueEmail(database, {
    type: 'report_ready', context: { readingType: reading.type, question: reading.question, reportTier },
  }, { userId }).catch((err) => logger.error('Report-ready email could not be queued', { err, readingId, userId }));
}

module.exports = { notifyReportReady };

'use strict';
const { isWrittenByPerson } = require('../domain/readingTypes');
const readingsRepo = require('../repositories/readings');
const { logger } = require('../utils/logger');
const { queueEmail } = require('./mailJobs');
const { NOTICE_LINK, sendNotice } = require('./notificationService');

/** In-app notice plus optional email. A mail failure never blocks report access. */
async function notifyReportReady(database, readingId, userId, reportTier) {
  if (!userId) return;
  const reading = await readingsRepo.findAccess(database, readingId);
  if (!reading) return;

  const deep = reportTier === 'deep_insights';
  const link = deep ? NOTICE_LINK.deepInsights(readingId) : NOTICE_LINK.reading(readingId);
  await (isWrittenByPerson(reading.type)
    ? sendNotice(database, 'personal_reading_ready', { userId, link })
    : sendNotice(database, 'report_ready', { userId, link, variables: { report: deep ? 'Deep Insights report' : 'Detailed report' } }));
  await queueEmail(database, {
    type: 'report_ready', context: { readingType: reading.type, question: reading.question, reportTier },
  }, { userId }).catch((err) => logger.error('Report-ready email could not be queued', { err, readingId, userId }));
}

module.exports = { notifyReportReady };

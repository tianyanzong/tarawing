'use strict';
const { id, now } = require('../db');
const notificationsRepo = require('../repositories/notifications');
const readingsRepo = require('../repositories/readings');
const usersRepo = require('../repositories/users');
const { logger } = require('../utils/logger');
const { recordAuditEvent } = require('./auditService');
const { selectEmailTemplate, sendReportReadyEmail } = require('./mailService');
const { getSiteSettings } = require('./settingsService');

/** In-app notice plus optional email. A mail failure never blocks report access. */
async function notifyReportReady(database, readingId, userId, reportTier) {
  if (!userId) return;
  const reading = await readingsRepo.findById(database, readingId);
  if (!reading) return;

  const label = reportTier === 'deep_insights' ? 'Deep Insights report' : 'Detailed report';
  await notificationsRepo.insertNotification(database, {
    id: id('ntf'), userId, type: 'report', message: `Your ${label} is ready.`, at: now(),
  });

  try {
    const settings = await getSiteSettings(database);
    if (!settings?.smtp?.enabled || !settings.smtp.host || !settings.smtp.fromEmail) return;
    const user = await usersRepo.findContactById(database, userId);
    if (!user?.email) return;
    await sendReportReadyEmail(
      settings.smtp,
      user.email,
      { readingType: reading.type, question: reading.question, reportTier },
      undefined,
      selectEmailTemplate(settings.emailTemplates, 'report_ready'),
    );
  } catch (error) {
    logger.error('Report-ready email failed', { err: error, readingId, userId, reportTier });
    await recordAuditEvent(database, {
      eventType: 'email.report_ready.error',
      message: 'Report-ready email failed',
      level: 'error',
      target: userId,
      metadata: {
        readingId,
        userId,
        reportTier,
        errorName: error?.name,
        errorMessage: error?.message,
      },
    }).catch((logError) => logger.error('Could not persist report email error log', { err: logError }));
  }
}

module.exports = { notifyReportReady };

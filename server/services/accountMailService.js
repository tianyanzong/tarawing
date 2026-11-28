'use strict';
const { db } = require('../db');
const { logger } = require('../utils/logger');
const { recordAuditEvent } = require('./auditService');
const { createAuthToken } = require('./authTokenService');
const { selectEmailTemplate, sendVerificationEmail } = require('./mailService');

/** Resolves false, without sending, when SMTP is not enabled and complete. */
async function sendUserVerificationEmail(user, settings, database = db) {
  if (!settings?.smtp?.enabled || !settings.smtp.host || !settings.smtp.fromEmail) return false;
  const { token } = await createAuthToken(database, user.id, 'email_verification');
  const template = selectEmailTemplate(settings.emailTemplates, 'email_verification');
  await sendVerificationEmail(settings.smtp, user.email, token, undefined, template);
  return true;
}

/** Logs a verification-email failure without failing the request that caused it. */
async function reportVerificationFailure(message, logMessage, userId, flow, err) {
  logger.error(message, { err, userId });
  await recordAuditEvent(db, {
    eventType: 'email.verification.error',
    message,
    level: 'error',
    target: userId,
    metadata: { userId, flow, errorName: err?.name, errorMessage: err?.message },
  }).catch((logError) => logger.error(logMessage, { err: logError }));
}

/**
 * Sends mail after the response, so response timing does not reveal whether
 * an account exists.
 */
function queueAuthEmail(task, message, metadata = {}) {
  setImmediate(() => {
    Promise.resolve()
      .then(task)
      .catch(async (err) => {
        logger.error(message, { err, ...metadata });
        await recordAuditEvent(db, {
          eventType: metadata.eventType || 'email.send.error',
          message,
          level: 'error',
          target: metadata.userId || null,
          metadata: {
            errorName: err?.name,
            errorMessage: err?.message,
            errorCode: err?.code,
            ...metadata,
          },
        }).catch((logError) => logger.error('Could not persist email error log', { err: logError }));
      });
  });
}

module.exports = { queueAuthEmail, reportVerificationFailure, sendUserVerificationEmail };

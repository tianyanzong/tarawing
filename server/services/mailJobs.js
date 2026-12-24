'use strict';
// Emails nobody waits for. A request only stores what to send; the job runner sends it
// and tries again when the mail server is down. The stored job never holds a password,
// a sign-in link or a customer's address: those are made or looked up when it is sent.
const crypto = require('crypto');
const { db } = require('../db');
const usersRepo = require('../repositories/users');
const { logger } = require('../utils/logger');
const { recordAuditEvent } = require('./auditService');
const { createAuthToken } = require('./authTokenService');
const { enqueue } = require('./jobQueue');
const { FinalJobError } = require('./jobRunner');
const {
  canSend, MailNotConfiguredError, selectEmailTemplate, sendContactEmail, sendNoticeEmail, sendPasswordResetEmail,
  sendReportReadyEmail, sendVerificationEmail,
} = require('./mailService');
const { getSiteSettings } = require('./settingsService');

const MINUTE = 60_000;
const RETRY_AFTER_MS = [MINUTE, 5 * MINUTE, 30 * MINUTE, 120 * MINUTE];

const EVENT_TYPE = {
  verification: 'email.verification.error',
  password_reset: 'email.password_reset.error',
  report_ready: 'email.report_ready.error',
  customer: 'email.payment_notice.error',
  customer_template: 'email.payment_notice.error',
  admin: 'email.admin_notice.error',
};

const fingerprint = (email) => crypto.createHash('sha256').update(email).digest('hex');

// No link rather than a wrong one: the seeded site URL points at localhost.
function siteLink(smtp, path) {
  try {
    const url = new URL(path, smtp.publicSiteUrl || '');
    return /^(localhost|127\.|\[::1\])/.test(url.hostname) ? '' : url.toString();
  } catch {
    return '';
  }
}
const noticeBody = (smtp, lines, path) => [...lines, '', siteLink(smtp, path)].join('\n').trim();

const SEND = {
  async verification({ settings, user, message, template }) {
    // The address changed after this was queued; the change queued its own email.
    if (user.email_verified_at || fingerprint(user.email) !== message.address) return;
    const { token } = await createAuthToken(db, user.id, 'email_verification');
    await sendVerificationEmail(settings.smtp, user.email, token, undefined, template('email_verification'));
  },
  async password_reset({ settings, user, message, template }) {
    if (fingerprint(user.email) !== message.address) return;
    const { token } = await createAuthToken(db, user.id, 'password_reset');
    await sendPasswordResetEmail(settings.smtp, user.email, token, undefined, template('password_reset'));
  },
  report_ready: ({ settings, user, message, template }) => sendReportReadyEmail(
    settings.smtp, user.email, message.context, undefined, template('report_ready'),
  ),
  customer: ({ settings, user, message }) => sendContactEmail(settings.smtp, user.email, {
    subject: message.subject, body: noticeBody(settings.smtp, message.lines, message.path),
  }),
  customer_template: ({ settings, user, message, template }) => sendNoticeEmail(
    settings.smtp, user.email, message.notice,
    { name: user.name || '', membership_url: siteLink(settings.smtp, message.path), ...message.variables },
    template(message.notice),
  ),
  admin: ({ settings, message }) => sendContactEmail(settings.smtp, settings.adminNotifyEmail, {
    subject: message.subject, body: noticeBody(settings.smtp, message.lines, message.path),
  }),
};

/** Stores an email to be sent. Resolves false when the site does not send email. */
async function queueEmail(database, message, {
  user = null, userId = user?.id || null, dedupeKey = null, maxAttempts = RETRY_AFTER_MS.length + 1,
} = {}) {
  const settings = await getSiteSettings(database);
  if (!canSend(settings.smtp) || (message.type === 'admin' && !settings.adminNotifyEmail)) return false;
  await enqueue(database, { kind: 'email', payload: message, userId, dedupeKey, maxAttempts });
  return true;
}

/** A link for this address only: if the account moves to another, the email is not sent. */
const queueAccountEmail = (database, type, user, options) => {
  const address = fingerprint(user.email);
  return queueEmail(database, { type, address }, { user, dedupeKey: `email:${type}:${user.id}:${address}`, ...options });
};

async function send(message, job) {
  const settings = await getSiteSettings(db);
  // Email was switched off, or the account went, while this waited.
  if (!canSend(settings.smtp)) return;
  const user = job.user_id ? await usersRepo.findProfileById(db, job.user_id) : null;
  if (message.type === 'admin' ? !settings.adminNotifyEmail : !user?.email) return;
  try {
    await SEND[message.type]({
      settings, user, message, template: (kind) => selectEmailTemplate(settings.emailTemplates, kind),
    });
  } catch (err) {
    if (err instanceof MailNotConfiguredError) throw new FinalJobError(err.message);
    throw err;
  }
}

function record(job, error, outcome) {
  const message = `An email could not be sent; ${outcome}`;
  const { type } = job.payload;
  logger.error(message, { err: error, type, userId: job.user_id });
  return recordAuditEvent(db, {
    eventType: EVENT_TYPE[type] || 'email.send.error',
    message,
    level: 'error',
    target: job.user_id || 'admin',
    metadata: {
      userId: job.user_id, attempt: job.attempts, errorName: error?.name, errorMessage: error?.message, errorCode: error?.code,
    },
  }).catch((err) => logger.error('Could not persist email error log', { err }));
}

const emailHandler = {
  run: send,
  delaysMs: RETRY_AFTER_MS,
  // Told once when it starts to fail and once when it is lost, not at every try.
  failed: (job, error) => (job.attempts === 1 ? record(job, error, 'it will be tried again.') : null),
  giveUp: (job, error) => record(job, error, 'no more tries.'),
};

module.exports = { emailHandler, queueAccountEmail, queueEmail };

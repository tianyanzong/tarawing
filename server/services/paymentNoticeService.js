// Emails about payments and drafts. Nothing waits for them: with SMTP off or
// failing, the admin overview and the reading page still show the same facts.
'use strict';
const usersRepo = require('../repositories/users');
const { logger } = require('../utils/logger');
const { recordAuditEvent } = require('./auditService');
const { selectEmailTemplate, sendContactEmail, sendNoticeEmail } = require('./mailService');
const { getSiteSettings } = require('./settingsService');

const canSend = (smtp) => !!(smtp?.enabled && smtp.host && smtp.fromEmail);
// No link rather than a wrong one: the seeded site URL points at localhost.
function link(smtp, path) {
  try {
    const url = new URL(path, smtp.publicSiteUrl || '');
    return /^(localhost|127\.|\[::1\])/.test(url.hostname) ? '' : url.toString();
  } catch {
    return '';
  }
}
const body = (smtp, lines, path) => [...lines, '', link(smtp, path)].join('\n').trim();

function reportFailure(database, eventType, target, error) {
  logger.error('Notice email failed', { err: error, eventType, target });
  return recordAuditEvent(database, {
    eventType,
    message: 'Notice email failed',
    level: 'error',
    target,
    metadata: { errorName: error?.name, errorMessage: error?.message },
  }).catch((logError) => logger.error('Could not persist notice email error log', { err: logError }));
}

/** To the address set in Admin > Settings > General, when there is one. */
async function emailAdmin(database, { subject, lines, path }) {
  try {
    const settings = await getSiteSettings(database);
    if (!settings.adminNotifyEmail || !canSend(settings.smtp)) return;
    await sendContactEmail(settings.smtp, settings.adminNotifyEmail, {
      subject, body: body(settings.smtp, lines, path),
    });
  } catch (error) {
    await reportFailure(database, 'email.admin_notice.error', 'admin', error);
  }
}

async function emailCustomer(database, userId, { subject, lines, path }) {
  try {
    const settings = await getSiteSettings(database);
    if (!canSend(settings.smtp)) return;
    const user = await usersRepo.findContactById(database, userId);
    if (!user?.email) return;
    await sendContactEmail(settings.smtp, user.email, {
      subject, body: body(settings.smtp, lines, path),
    });
  } catch (error) {
    await reportFailure(database, 'email.payment_notice.error', userId, error);
  }
}

/** An email worded by the template of this kind in Admin > Settings, else by the built-in text. */
async function emailCustomerFromTemplate(database, userId, kind, variables, path) {
  try {
    const settings = await getSiteSettings(database);
    if (!canSend(settings.smtp)) return;
    const user = await usersRepo.findContactById(database, userId);
    if (!user?.email) return;
    await sendNoticeEmail(
      settings.smtp, user.email, kind,
      { name: user.name || '', membership_url: link(settings.smtp, path), ...variables },
      selectEmailTemplate(settings.emailTemplates, kind),
    );
  } catch (error) {
    await reportFailure(database, 'email.payment_notice.error', userId, error);
  }
}

/** Starts a notice without making the caller wait for the mail server. */
function inBackground(send) {
  send.catch((err) => logger.error('Notice email failed', { err }));
}

module.exports = { emailAdmin, emailCustomer, emailCustomerFromTemplate, inBackground };

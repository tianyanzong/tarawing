'use strict';
// The site settings that decide where payments go and what the site's emails say
// and link to. Changing them takes a super admin and their password; every change is
// recorded with what it was before, and reported by email.
const crypto = require('crypto');
const { db } = require('../db');
const { imageId } = require('../domain/paymentImage');
const { HttpError } = require('../utils/http');
const { logger } = require('../utils/logger');
const { confirmPassword } = require('./adminAccountService');
const { recordAuditEvent } = require('./auditService');
const { canSend, sendContactEmail } = require('./mailService');
const { sanitizeSmtpForAdmin } = require('./settingsSecurity');

const hash = (text) => (text ? crypto.createHash('sha256').update(text).digest('hex') : null);

/** What is compared and recorded: a QR image only as its hash, the mail password never. */
const describe = (settings = {}) => ({
  paymentMethods: (Array.isArray(settings.paymentMethods) ? settings.paymentMethods : []).map((method) => ({
    id: method.id, name: method.name, enabled: method.enabled === true, qrHash: imageId(method.qrImage) || hash(method.qrImage),
  })),
  smtp: sanitizeSmtpForAdmin(settings.smtp),
});

/** The names of the parts that differ. The page sends everything back, so sending is not changing. */
function changedParts(current, next, incoming) {
  const [before, after] = [describe(current), describe(next)];
  const parts = Object.keys(after).filter((part) => JSON.stringify(before[part]) !== JSON.stringify(after[part]));
  if (incoming.smtp?.password?.trim() && !parts.includes('smtp')) parts.push('smtp');
  return parts;
}

async function authorize(admin, currentPassword) {
  if (!admin?.isSuper) {
    throw new HttpError(403, 'Only a super admin can change payment methods or the email server settings.');
  }
  await confirmPassword(admin, currentPassword);
}

/** To the address, and through the server, in force before the change: the new ones may be the problem. */
async function notify(settings, admin, names) {
  if (!settings.adminNotifyEmail || !canSend(settings.smtp)) return;
  await sendContactEmail(settings.smtp, settings.adminNotifyEmail, {
    subject: `Site settings changed: ${names}`,
    body: `${admin.username} changed the ${names} in Admin > Settings.\n\nIf you did not expect this, check the settings and the audit log now.`,
  });
}

const PART_NAME = { paymentMethods: 'payment methods', smtp: 'email server settings' };

async function report({ current, next, parts, admin }) {
  const names = parts.map((part) => PART_NAME[part]).join(' and ');
  const only = (view) => Object.fromEntries(parts.map((part) => [part, view[part]]));
  await recordAuditEvent(db, {
    eventType: 'settings.sensitive_change',
    message: `Changed the ${names}.`,
    level: 'warn',
    admin,
    target: 'site',
    metadata: { before: only(describe(current)), after: only(describe(next)) },
  });
  notify(current, admin, names).catch(async (err) => {
    logger.error('Settings-change email failed', { err });
    await recordAuditEvent(db, {
      eventType: 'email.settings_change.error', message: 'Settings-change email failed', level: 'error', target: 'site',
      metadata: { errorName: err?.name, errorMessage: err?.message },
    }).catch((logError) => logger.error('Could not persist settings-change email error log', { err: logError }));
  });
}

module.exports = { authorize, changedParts, report };

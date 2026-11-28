'use strict';
const { db, id, now } = require('../db');
const auditLogsRepo = require('../repositories/auditLogs');
const usersRepo = require('../repositories/users');
const { listAdminUsers } = require('../repositories/lists');
const { HttpError } = require('../utils/http');
const { logger } = require('../utils/logger');
const { recordAuditEvent } = require('./auditService');
const { MailNotConfiguredError, sendContactEmail } = require('./mailService');
const { getSiteSettings } = require('./settingsService');

const listUsers = (filters) => listAdminUsers(db, filters);
const setUserRole = (userId, role) => usersRepo.setRole(db, userId, role, now());
const deleteUser = (userId) => usersRepo.deleteById(db, userId);

async function recordContactFailure(error, admin, userId) {
  const notConfigured = error instanceof MailNotConfiguredError;
  if (!notConfigured) {
    logger.error('Admin contact email failed', { err: error, userId, adminId: admin.id });
  }
  await recordAuditEvent(db, {
    eventType: 'email.contact.error',
    message: notConfigured ? 'Admin contact email failed: SMTP is not configured' : 'Admin contact email failed',
    level: 'error',
    admin,
    target: userId,
    metadata: { userId, errorName: error?.name, errorMessage: error?.message },
  }).catch((logError) => logger.error('Could not persist contact email error log', { err: logError }));
}

async function contactUser(userId, message, admin) {
  const user = await usersRepo.findContactById(db, userId);
  if (!user) throw new HttpError(404, 'User not found.');

  const settings = await getSiteSettings();
  try {
    await sendContactEmail(
      settings.smtp || {},
      user.email,
      message,
      { name: user.name || '', email: user.email },
    );
  } catch (error) {
    await recordContactFailure(error, admin, user.id);
    if (error instanceof MailNotConfiguredError) throw new HttpError(400, error.message);
    throw new HttpError(502, 'Could not send the contact email. Check the SMTP settings.');
  }

  await auditLogsRepo.insertAdminAction(db, {
    id: id('log'), admin, action: 'user.contact', target: user.id, meta: { subject: message.subject }, at: now(),
  });
}

module.exports = { contactUser, deleteUser, listUsers, setUserRole };

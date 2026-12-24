'use strict';
const { db, id, now } = require('../db');
const auditLogsRepo = require('../repositories/auditLogs');
const ordersRepo = require('../repositories/orders');
const usersRepo = require('../repositories/users');
const { listAdminUsers } = require('../repositories/lists');
const { HttpError } = require('../utils/http');
const { logger } = require('../utils/logger');
const { recordAuditEvent } = require('./auditService');
const { MailNotConfiguredError, sendContactEmail } = require('./mailService');
const { getSiteSettings } = require('./settingsService');
const { closePaymentPages, refuseOpenPages } = require('./stripeCheckoutService');

const listUsers = (filters) => listAdminUsers(db, filters);

async function setUserRole(userId, role, admin) {
  const { rowCount } = await usersRepo.setRole(db, userId, role, now());
  if (!rowCount) throw new HttpError(404, 'User not found.');
  await recordAuditEvent(db, {
    eventType: 'user.role', message: `Set an account to ${role}.`, admin, target: userId, metadata: { role },
  });
}

/** Deleting a user deletes their orders too, so payment records stop it. */
async function deleteUser(userId, admin) {
  const refuseWithPayments = async (database) => {
    if ((await ordersRepo.countFinancial(database, userId)).c > 0) {
      throw new HttpError(409, 'This account has payment records and cannot be deleted. Ban it instead.');
    }
  };
  await refuseWithPayments(db);
  await closePaymentPages(await ordersRepo.listUnpaidOfUser(db, userId));
  await db.tx(async (tx) => {
    // Locked first: a payment that arrives now waits, or has already made its record.
    refuseOpenPages(await ordersRepo.lockUnpaidOfUser(tx, userId));
    await refuseWithPayments(tx);
    const { rowCount } = await usersRepo.deleteById(tx, userId);
    if (!rowCount) throw new HttpError(404, 'User not found.');
  });
  await recordAuditEvent(db, { eventType: 'user.delete', message: 'Deleted an account.', admin, target: userId });
}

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

'use strict';
const { db, id, now } = require('../db');
const adminsRepo = require('../repositories/admins');
const twoFactor = require('./adminTwoFactorService');
const { recordAuditEvent } = require('./auditService');
const { allow, forget } = require('./rateLimitService');
const { parsePerms } = require('../domain/adminPermissions');
const { HttpError } = require('../utils/http');
const { comparePassword, hashPassword, passwordMatches } = require('../utils/passwords');
const { signAdminToken } = require('../utils/signInTokens');

const CONFIRM_ATTEMPTS = 10;
const CONFIRM_WINDOW_MS = 15 * 60 * 1000;

/**
 * With two-step sign-in required, a correct password alone answers with the next
 * step: enter a code, or first set up an authenticator.
 */
async function login({ username, password, code }) {
  const admin = await adminsRepo.findByUsername(db, username);
  if (!(await passwordMatches(password, admin)) || admin.status !== 'enabled') {
    throw new HttpError(401, 'Incorrect username or password.');
  }
  const identity = { username: admin.username, role: admin.role };
  if (!(await twoFactor.isRequired())) return { token: signAdminToken(admin), ...identity };

  if (!admin.totp_secret) {
    if (!code) return { step: 'setup', ...(await twoFactor.beginEnrolment(admin)) };
    const { admin: enrolled, recoveryCodes } = await twoFactor.finishEnrolment(admin, code);
    return { token: signAdminToken(enrolled, { twoFactor: true }), recoveryCodes, ...identity };
  }
  if (!code) return { step: 'code' };
  if (!(await twoFactor.verifyCode(admin, code))) throw new HttpError(401, 'That code is not correct.');
  return { token: signAdminToken(admin, { twoFactor: true }), ...identity };
}

async function changePassword(actingAdmin, { currentPassword, newPassword }) {
  const admin = await adminsRepo.findById(db, actingAdmin.id);
  if (!(await comparePassword(currentPassword, admin.password))) {
    throw new HttpError(400, 'Current password is incorrect.');
  }
  const updated = await adminsRepo.updatePassword(db, admin.id, await hashPassword(newPassword), now());
  return { token: signAdminToken(updated, { twoFactor: actingAdmin.twoFactor }) };
}

/** Ends every sign-in of this admin, the one asking included. */
async function logoutEverywhere(actingAdmin) {
  await adminsRepo.endSessions(db, actingAdmin.id, now());
  await recordAuditEvent(db, {
    eventType: 'admin.logout_everywhere', message: 'Signed out on every device.', admin: actingAdmin, target: actingAdmin.id,
  });
}

/**
 * A sign-in left open is not enough for a change that moves money or mail, or that
 * decides who is an admin. Only the
 * password counts as an attempt; leaving it out just asks for it.
 */
async function confirmPassword(actingAdmin, currentPassword) {
  const refuse = (message) => new HttpError(400, message, { code: 'PASSWORD_REQUIRED' });
  if (!currentPassword) throw refuse('Enter your password to make this change.');
  const key = `confirm:${actingAdmin.id}`;
  if (!(await allow(key, CONFIRM_ATTEMPTS, CONFIRM_WINDOW_MS))) {
    throw new HttpError(429, 'Too many attempts. Please try again in 15 minutes.');
  }
  const admin = await adminsRepo.findById(db, actingAdmin.id);
  if (!(await comparePassword(currentPassword, admin.password))) throw refuse('That password is not correct.');
  await forget(key);
}

async function listAdmins() {
  const rows = await adminsRepo.listAll(db);
  return rows.map((row) => ({ ...row, permissions: parsePerms(row.permissions) }));
}

async function createAdmin({ username, password, role, permissions, currentPassword }, actingAdmin) {
  await confirmPassword(actingAdmin, currentPassword);
  if (await adminsRepo.findIdByUsername(db, username)) {
    throw new HttpError(409, 'That username is already taken.');
  }
  const passwordHash = await hashPassword(password);
  const adminId = id('adm');
  await adminsRepo.insertAdmin(db, { id: adminId, username, passwordHash, role, permissions, at: now() });
  await recordAuditEvent(db, {
    eventType: 'admin.create', message: `Added the admin ${username}.`, admin: actingAdmin, target: adminId,
    metadata: { role, permissions },
  });
  return { id: adminId, username, role, permissions };
}

async function deleteAdmin(adminId, actingAdmin, currentPassword) {
  if (adminId === actingAdmin.id) throw new HttpError(400, 'You cannot delete your own account.');
  await confirmPassword(actingAdmin, currentPassword);
  const { rowCount } = await adminsRepo.deleteById(db, adminId);
  if (!rowCount) throw new HttpError(404, 'Admin not found.');
  await recordAuditEvent(db, {
    eventType: 'admin.delete', message: 'Removed an admin.', admin: actingAdmin, target: adminId,
  });
}

async function resetTwoFactor(adminId, actingAdmin, currentPassword) {
  await confirmPassword(actingAdmin, currentPassword);
  await twoFactor.reset(adminId, actingAdmin);
}

module.exports = {
  changePassword, confirmPassword, createAdmin, deleteAdmin, listAdmins, login, logoutEverywhere, resetTwoFactor,
};

'use strict';
const bcrypt = require('bcryptjs');
const { db, id, now } = require('../db');
const adminsRepo = require('../repositories/admins');
const twoFactor = require('./adminTwoFactorService');
const { recordAuditEvent } = require('./auditService');
const { parsePerms, signAdminToken } = require('../middlewares/auth');
const { HttpError } = require('../utils/http');

/**
 * With two-step sign-in required, a correct password alone answers with the next
 * step: enter a code, or first set up an authenticator.
 */
async function login({ username, password, code }) {
  const admin = await adminsRepo.findByUsername(db, username);
  if (!admin || admin.status !== 'enabled' || !(await bcrypt.compare(password, admin.password))) {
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
  if (!(await bcrypt.compare(currentPassword, admin.password))) {
    throw new HttpError(400, 'Current password is incorrect.');
  }
  const updated = await adminsRepo.updatePassword(db, admin.id, await bcrypt.hash(newPassword, 10), now());
  return { token: signAdminToken(updated, { twoFactor: actingAdmin.twoFactor }) };
}

async function listAdmins() {
  const rows = await adminsRepo.listAll(db);
  return rows.map((row) => ({ ...row, permissions: parsePerms(row.permissions) }));
}

async function createAdmin({ username, password, role, permissions }, actingAdmin) {
  if (await adminsRepo.findIdByUsername(db, username)) {
    throw new HttpError(409, 'That username is already taken.');
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const adminId = id('adm');
  await adminsRepo.insertAdmin(db, { id: adminId, username, passwordHash, role, permissions, at: now() });
  await recordAuditEvent(db, {
    eventType: 'admin.create', message: `Added the admin ${username}.`, admin: actingAdmin, target: adminId,
    metadata: { role, permissions },
  });
  return { id: adminId, username, role, permissions };
}

async function deleteAdmin(adminId, actingAdmin) {
  if (adminId === actingAdmin.id) throw new HttpError(400, 'You cannot delete your own account.');
  const { rowCount } = await adminsRepo.deleteById(db, adminId);
  if (!rowCount) throw new HttpError(404, 'Admin not found.');
  await recordAuditEvent(db, {
    eventType: 'admin.delete', message: 'Removed an admin.', admin: actingAdmin, target: adminId,
  });
}

module.exports = { changePassword, createAdmin, deleteAdmin, listAdmins, login };

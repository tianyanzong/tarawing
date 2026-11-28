'use strict';
const bcrypt = require('bcryptjs');
const { db, id, now } = require('../db');
const adminsRepo = require('../repositories/admins');
const { parsePerms, signAdminToken } = require('../middlewares/auth');
const { HttpError } = require('../utils/http');

async function login({ username, password }) {
  const admin = await adminsRepo.findByUsername(db, username);
  if (!admin || admin.status !== 'enabled' || !(await bcrypt.compare(password, admin.password))) {
    throw new HttpError(401, 'Incorrect username or password.');
  }
  return { token: signAdminToken(admin), username: admin.username, role: admin.role };
}

async function listAdmins() {
  const rows = await adminsRepo.listAll(db);
  return rows.map((row) => ({ ...row, permissions: parsePerms(row.permissions) }));
}

async function createAdmin({ username, password, role, permissions }) {
  if (await adminsRepo.findIdByUsername(db, username)) {
    throw new HttpError(409, 'That username is already taken.');
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const adminId = id('adm');
  await adminsRepo.insertAdmin(db, { id: adminId, username, passwordHash, role, permissions, at: now() });
  return { id: adminId, username, role, permissions };
}

async function deleteAdmin(adminId, actingAdmin) {
  if (adminId === actingAdmin.id) throw new HttpError(400, 'You cannot delete your own account.');
  await adminsRepo.deleteById(db, adminId);
}

module.exports = { createAdmin, deleteAdmin, listAdmins, login };

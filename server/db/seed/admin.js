'use strict';
// The first super admin, whose password comes from the environment.
const bcrypt = require('bcryptjs');
const { logger } = require('../../utils/logger');
const { db, id, now } = require('../pool');

async function ensureSuperAdmin(database = db) {
  const username = process.env.ADMIN_USERNAME || 'admin';
  const existing = await database.one('SELECT id FROM admins WHERE username=$1', [username]);
  if (existing) return;
  const password = process.env.ADMIN_TOKEN;
  if (!password) throw new Error('ADMIN_TOKEN is not set. It becomes the password of the first super admin; set it in server/.env.');
  const hash = await bcrypt.hash(password, 10);
  await database.run(
    `INSERT INTO admins (id, username, password, role, permissions, status, created_at, updated_at)
     VALUES ($1,$2,$3,'super',$4,'enabled',$5,$5)`,
    [id('adm'), username, hash, JSON.stringify(['users', 'orders', 'readings', 'consults', 'settings', 'content']), now()]
  );
  logger.info('Super admin created', { username });
}

module.exports = { ensureSuperAdmin };

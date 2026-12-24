'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', '..', 'server', 'package.json'),
);
// Lets a test call services directly: the server's own pool is pointed at a
// throwaway schema of the `_test` database before any server module loads.
const crypto = require('node:crypto');

async function useServiceDatabase(t, connectionString) {
  const url = new URL(connectionString);
  if (!url.pathname.endsWith('_test')) {
    throw new Error('TEST_DATABASE_URL must point to a database whose name ends with _test.');
  }
  const { Client } = serverRequire('pg');
  const admin = new Client({ connectionString });
  await admin.connect();
  const schema = `tarawing_svc_${process.pid}_${Date.now()}`;
  await admin.query(`CREATE SCHEMA "${schema}"`);
  url.searchParams.set('options', `-c search_path=${schema}`);
  process.env.DATABASE_URL = url.toString();
  process.env.DB_REINIT = 'false';
  process.env.SETTINGS_ENCRYPTION_KEY = 'service-test-settings-key';
  process.env.JWT_SECRET = 'service-test-jwt-secret';

  const mod = serverRequire('./db');
  t.after(async () => {
    await mod.closeDb();
    await admin.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await admin.end();
  });
  await mod.withoutTimeLimit(mod.initSchema);

  let counter = 0;
  async function addUser(name = 'Test') {
    counter += 1;
    const userId = `usr_${crypto.randomBytes(6).toString('hex')}`;
    await mod.db.run(
      `INSERT INTO users (id,name,email,password,role,created_at,updated_at) VALUES ($1,$2,$3,'x','normal',$4,$4)`,
      [userId, name, `${name.toLowerCase()}${counter}@example.test`, mod.now()],
    );
    return userId;
  }
  return { ...mod, addUser };
}

module.exports = { serverRequire, useServiceDatabase };

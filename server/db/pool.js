'use strict';
// The connection pool, the handle every repository is given, and new ids.
const { Pool } = require('pg');
const crypto = require('crypto');
const { logger } = require('../utils/logger');

// Nothing here should take this long: whatever does would keep one of the ten connections from visitors.
const limitMs = (name) => Number(process.env[name]) || 30_000;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://localhost/tarawing',
  max: 10, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000,
  statement_timeout: limitMs('DB_STATEMENT_TIMEOUT_MS'),
  idle_in_transaction_session_timeout: limitMs('DB_IDLE_TRANSACTION_TIMEOUT_MS'),
});
pool.on('error', (err) => logger.error('DB pool error', { err }));

const handleOf = (client) => ({
  query: (sql, p = []) => client.query(sql, p),
  one: async (sql, p = []) => { const r = await client.query(sql, p); return r.rows[0] || null; },
  all: async (sql, p = []) => { const r = await client.query(sql, p); return r.rows; },
  run: async (sql, p = []) => client.query(sql, p),
});

/** Lends one connection to `work`. One that broke meanwhile is thrown away, not handed out again. */
async function withClient(work) {
  const client = await pool.connect();
  let broken = null;
  // Without a listener, a connection ended by the server would end the process.
  const onError = (err) => { broken = err; logger.error('DB connection error', { err }); };
  client.on('error', onError);
  try {
    return await work(client);
  } finally {
    client.off('error', onError);
    client.release(broken || undefined);
  }
}

/** For upgrading the tables: a new index on a large one may take longer than any request may. */
const withoutTimeLimit = (work) => withClient(async (client) => {
  await client.query('SET statement_timeout = 0');
  try {
    return await work(handleOf(client));
  } finally {
    await client.query('RESET statement_timeout');
  }
});

const db = {
  ...handleOf(pool),
  tx: (fn) => withClient(async (client) => {
    try {
      await client.query('BEGIN');
      const result = await fn(handleOf(client));
      await client.query('COMMIT');
      return result;
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    }
  }),
};

const id = (prefix) => `${prefix}_${crypto.randomBytes(10).toString('hex')}`;
const now = () => new Date().toISOString();
const closeDb = () => pool.end();

module.exports = { closeDb, db, id, now, withoutTimeLimit };

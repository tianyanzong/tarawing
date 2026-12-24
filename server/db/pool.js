'use strict';
// The connection pool, the handle every repository is given, and new ids.
const { Pool } = require('pg');
const crypto = require('crypto');
const { logger } = require('../utils/logger');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://localhost/tarawing',
  max: 10, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000,
});
pool.on('error', (err) => logger.error('DB pool error', { err }));

const db = {
  query: (sql, p = []) => pool.query(sql, p),
  one: async (sql, p = []) => { const r = await pool.query(sql, p); return r.rows[0] || null; },
  all: async (sql, p = []) => { const r = await pool.query(sql, p); return r.rows; },
  run: async (sql, p = []) => pool.query(sql, p),
  tx: async (fn) => {
    const client = await pool.connect();
    const scoped = {
      query: (sql, p = []) => client.query(sql, p),
      one: async (sql, p = []) => { const r = await client.query(sql, p); return r.rows[0] || null; },
      all: async (sql, p = []) => { const r = await client.query(sql, p); return r.rows; },
      run: async (sql, p = []) => client.query(sql, p),
    };
    try {
      await client.query('BEGIN');
      const result = await fn(scoped);
      await client.query('COMMIT');
      return result;
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  },
};

const id = (prefix) => `${prefix}_${crypto.randomBytes(10).toString('hex')}`;
const now = () => new Date().toISOString();
const closeDb = () => pool.end();

module.exports = { closeDb, db, id, now };

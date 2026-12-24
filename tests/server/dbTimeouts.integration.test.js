'use strict';
// A query or a transaction that hangs gives its connection back, and a connection
// that breaks inside a transaction does not end the process.
process.env.DB_STATEMENT_TIMEOUT_MS = '1000';
process.env.DB_IDLE_TRANSACTION_TIMEOUT_MS = '1000';
const { serverRequire, useServiceDatabase } = require('./support/serviceDatabase');
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { setTimeout: wait } = require('node:timers/promises');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;

dbTest('time limits of the database connections', { timeout: 120000 }, async (t) => {
  const { db } = await useServiceDatabase(t, connectionString);
  const { withoutTimeLimit } = serverRequire('./db');

  await t.test('a statement that runs too long is ended', async () => {
    await assert.rejects(db.one('SELECT pg_sleep(4)'), { code: '57014' });
    assert.equal((await db.one('SELECT 1 AS n')).n, 1);
  });

  await t.test('a transaction left idle is ended and undone, and the process goes on', async () => {
    await assert.rejects(db.tx(async (tx) => {
      await tx.run("INSERT INTO faq (id,question,answer,created_at) VALUES ('faq_idle','q','a','x')");
      await wait(2500);
      await tx.one('SELECT 1');
    }));
    assert.equal(await db.one("SELECT id FROM faq WHERE id='faq_idle'"), null);
  });

  await t.test('upgrading the tables has no limit, and the limit is back afterwards', async () => {
    const limitOf = async (database) => (await database.one('SHOW statement_timeout')).statement_timeout;
    await withoutTimeLimit(async (database) => {
      assert.equal(await limitOf(database), '0');
      await database.run('SELECT pg_sleep(1.4)');
    });
    for (let i = 0; i < 10; i += 1) assert.equal(await limitOf(db), '1s');
  });
});

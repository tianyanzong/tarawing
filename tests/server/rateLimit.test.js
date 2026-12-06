'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
serverRequire('dotenv').config({ quiet: true });

// Attempt counters live in PostgreSQL: exact under concurrency, shared with other
// processes, reset when the window ends, and never a reason to refuse a sign-in.
const assert = require('node:assert/strict');
const test = require('node:test');
const { startApiServer } = require('./support/apiServer');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;

test('the limiter lets a request through when the counters cannot be read', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { allow } = serverRequire('./services/rateLimitService');
  const broken = { one: async () => { throw new Error('relation "rate_limit_buckets" does not exist'); } };
  assert.equal(await allow('ip:203.0.113.1', 1, 1000, broken), true);
  assert.equal(await allow('ip:203.0.113.1', 1, 1000, broken), true);
  // A reply that has no count is treated the same way.
  assert.equal(await allow('ip:203.0.113.1', 1, 1000, { one: async () => null }), true);
});

dbTest('rate limit counters', { timeout: 600000 }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  const { database } = api;
  const { allow, purgeExpired } = serverRequire('./services/rateLimitService');

  await t.test('200 concurrent sign-in attempts are counted exactly', async () => {
    const statuses = await Promise.all(Array.from({ length: 200 }, () => (
      api.call('POST', '/api/admin/login', { body: {} }).then((response) => response.status)
    )));
    assert.equal(statuses.filter((status) => status === 429).length, 180);
    assert.equal(statuses.filter((status) => status === 400).length, 20);
  });

  await t.test('the count is in the database, where every process sees it', async () => {
    const rows = await database.all("SELECT key,count FROM rate_limit_buckets WHERE key LIKE 'ip:%'");
    assert.equal(rows.length, 1);
    assert.equal(rows[0].count, 200);
    // A blocked client stays blocked: the server holds no counts of its own.
    assert.equal((await api.call('POST', '/api/admin/login', { body: {} })).status, 429);
  });

  await t.test('a window that ends starts again', async () => {
    assert.equal(await allow('test:window', 2, 1500, database), true);
    assert.equal(await allow('test:window', 2, 1500, database), true);
    assert.equal(await allow('test:window', 2, 1500, database), false);
    await new Promise((resolve) => setTimeout(resolve, 1700));
    assert.equal(await allow('test:window', 2, 1500, database), true);
  });

  await t.test('only expired counters are purged', async () => {
    await database.run("INSERT INTO rate_limit_buckets (key,count,reset_at) VALUES ('old:1',3,$1),('new:1',3,$2)", [Date.now() - 1000, Date.now() + 600000]);
    await purgeExpired(database);
    const keys = (await database.all("SELECT key FROM rate_limit_buckets WHERE key LIKE '%:1'")).map((row) => row.key);
    assert.deepEqual(keys, ['new:1']);
  });
});

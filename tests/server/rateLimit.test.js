'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
serverRequire('dotenv').config({ quiet: true });

// Attempt counters live in PostgreSQL: exact under concurrency, shared with other
// processes and reset when the window ends. Without them the limit still holds.
const assert = require('node:assert/strict');
const test = require('node:test');
const { startApiServer } = require('./support/apiServer');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;

test('when the counters cannot be read, sign-in works but stays limited', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { allow } = serverRequire('./services/rateLimitService');
  const broken = { one: async () => { throw new Error('relation "rate_limit_buckets" does not exist'); } };
  const attempt = () => allow('ip:203.0.113.1', 2, 60000, broken);
  assert.deepEqual([await attempt(), await attempt(), await attempt()], [true, true, false]);
  assert.equal(await allow('ip:203.0.113.2', 2, 60000, broken), true, 'another key is not affected');
  // A reply that has no count is treated the same way.
  const empty = { one: async () => null };
  assert.equal(await allow('ip:203.0.113.1', 1, 60000, empty), true);
  assert.equal(await allow('ip:203.0.113.1', 1, 60000, empty), false);
});

test('a burst against a slow database cannot get past the limit', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { allow } = serverRequire('./services/rateLimitService');
  let queries = 0;
  // Every query times out, as when no connection comes free.
  const slow = {
    one: () => {
      queries += 1;
      return new Promise((_resolve, reject) => setTimeout(() => reject(new Error('timeout exceeded')), 30));
    },
  };
  const results = await Promise.all(Array.from({ length: 200 }, () => allow('ip:198.51.100.7', 20, 60000, slow)));
  assert.equal(results.filter(Boolean).length, 20);
  assert.equal(queries, 20, 'refused attempts add no load');
});

test('the count kept without the database also ends with its window', async (t) => {
  t.mock.method(console, 'error', () => {});
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  const { allow } = serverRequire('./services/rateLimitService');
  const broken = { one: async () => { throw new Error('down'); } };
  assert.equal(await allow('ip:192.0.2.1', 1, 500, broken), true);
  assert.equal(await allow('ip:192.0.2.1', 1, 500, broken), false);
  t.mock.timers.tick(500);
  assert.equal(await allow('ip:192.0.2.1', 1, 500, broken), true);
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
    // The 180 refused attempts were answered without asking the database.
    assert.equal(rows[0].count, 20);
    // A blocked client stays blocked.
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

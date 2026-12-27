'use strict';
// Requests are counted by route, and an admin is told when too many fail or are slow.
const { serverRequire, useServiceDatabase } = require('./support/serviceDatabase');
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const MINUTE = 60 * 1000;
const SMTP = { enabled: true, host: 'smtp.example.test', port: 587, fromEmail: 'a@example.test', publicSiteUrl: 'https://example.test' };

dbTest('request counts, and the notice when they look bad', { timeout: 120000 }, async (t) => {
  const { db, id } = await useServiceDatabase(t, connectionString);
  const stats = serverRequire('./services/requestStatsService');
  const start = '2026-12-20T04:58:00.000Z';
  const after = (minutes) => new Date(Date.parse(start) + minutes * MINUTE).toISOString();
  const many = (n, row) => { for (let i = 0; i < n; i += 1) stats.record({ route: 'GET /api/faq', status: 200, ms: 10, ...row }); };
  const emails = async () => (await db.all("SELECT payload FROM jobs WHERE kind='email' ORDER BY created_at")).map((row) => row.payload);
  const events = () => db.all("SELECT action,meta FROM audit_logs WHERE action LIKE 'site.%' ORDER BY created_at");

  await t.test('a real request is counted by its route, without the address asked for', async () => {
    const { createApp } = serverRequire('./app');
    const server = await new Promise((resolve) => { const s = createApp().listen(0, '127.0.0.1', () => resolve(s)); });
    t.after(() => server.close());
    const base = `http://127.0.0.1:${server.address().port}`;
    for (const path of ['/api/readings/rd_secret', '/api/readings/rd_other', '/api/health', '/api/nowhere/secret']) {
      await (await fetch(base + path)).text();
    }
    // The count is taken when the connection reports the end, just after the answer.
    for (let i = 0; i < 100; i += 1) {
      await stats.flush(start);
      const { c } = await db.one('SELECT COALESCE(SUM(requests),0)::int AS c FROM request_stats');
      if (c >= 3) break;
      await new Promise((resolve) => { setTimeout(resolve, 20); });
    }
    const rows = await db.all('SELECT hour,route,requests,errors FROM request_stats ORDER BY route COLLATE "C"');
    assert.deepEqual(rows, [
      { hour: '2026-12-20T04', route: '(no route)', requests: 1, errors: 0 },
      { hour: '2026-12-20T04', route: 'GET /api/readings/:id', requests: 2, errors: 0 },
    ]);
    await db.run('DELETE FROM request_stats');
  });

  await t.test('counts of one hour are added up, and what cannot be written waits', async () => {
    many(3); many(1, { status: 503 }); many(1, { route: 'GET /pdf', ms: 2500.4 });
    await stats.flush(start);
    many(2, { ms: 40 });
    await db.run('ALTER TABLE request_stats RENAME TO request_stats_away');
    await assert.rejects(stats.flush(after(1)));
    await db.run('ALTER TABLE request_stats_away RENAME TO request_stats');
    many(1, { status: 404 });
    await stats.flush(after(1));
    const { total, routes, slowMs } = await stats.getRequestStats(1, after(1));
    assert.deepEqual(total, { requests: 8, errors: 1, slow: 1 });
    assert.equal(slowMs, 2000);
    assert.deepEqual(routes, [
      { route: 'GET /api/faq', requests: 7, errors: 1, slow: 0, average_ms: 19, slowest_ms: 40 },
      { route: 'GET /pdf', requests: 1, errors: 0, slow: 1, average_ms: 2500, slowest_ms: 2500 },
    ]);
  });

  await t.test('a few errors are no reason to write to anybody', async () => {
    await stats.judge(after(1));
    assert.deepEqual(await events(), []);
  });

  await t.test('many errors are noted once and mailed once, naming the routes only', async () => {
    await db.run(
      `INSERT INTO settings (key,value,updated_at) VALUES ('site',$1,$2) ON CONFLICT (key) DO UPDATE SET value=$1`,
      [JSON.stringify({ smtp: SMTP, adminNotifyEmail: 'owner@example.test' }), start],
    );
    many(6, { route: 'POST /api/readings', status: 500 });
    const at = new Date().toISOString();
    await stats.flush(at);
    await stats.judge(at);
    await stats.judge(at);
    const found = await events();
    assert.deepEqual(found.map((row) => row.action), ['site.errors.error']);
    assert.equal(found[0].meta.message, '6 of 6 requests in the last 10 minutes failed with a server error.');
    const sent = await emails();
    assert.equal(sent.length, 1);
    assert.equal(sent[0].type, 'admin');
    assert.equal(sent[0].path, '/admin/monitor');
    assert.deepEqual(sent[0].lines.slice(1), ['POST /api/readings: 6 of 6']);
  });

  await t.test('after ten minutes the errors are past, and slowness is a notice of its own', async () => {
    const later = new Date(Date.now() + 11 * MINUTE).toISOString();
    many(12, { ms: 3000 });
    await stats.flush(later);
    await stats.judge(later);
    assert.deepEqual((await events()).map((row) => row.action), ['site.errors.error', 'site.slow.error']);
    assert.equal((await emails()).length, 2);
  });

  await t.test('trouble that is still there six hours later is told again', async () => {
    const later = new Date(Date.now() + 6 * 60 * MINUTE + MINUTE).toISOString();
    many(6, { status: 500 });
    await stats.flush(later);
    await stats.judge(later);
    assert.equal((await events()).filter((row) => row.action === 'site.errors.error').length, 2);
  });

  await t.test('the overview shows the last day, and old counts are removed', async () => {
    const { getStats } = serverRequire('./services/adminOverviewService');
    const { purgeRecords } = serverRequire('./services/retentionService');
    await db.run('DELETE FROM request_stats');
    const hour = (days) => new Date(Date.now() - days * 24 * 60 * MINUTE).toISOString().slice(0, 13);
    const put = (days, requests, errors, slow) => db.run(
      `INSERT INTO request_stats VALUES ($1,$2,$3,$4,$5,10,10)`, [hour(days), id('r'), requests, errors, slow],
    );
    await put(0, 400, 2, 1); await put(3, 50, 9, 9); await put(31, 7, 7, 7);
    const { alerts } = await getStats();
    assert.equal(alerts.requests, 400);
    assert.equal(alerts.serverErrors, 2);
    assert.equal(alerts.slowRequests, 1);
    assert.equal(alerts.slowNotable, false);
    assert.equal((await stats.getRequestStats(7)).total.errors, 11);
    await purgeRecords();
    assert.equal((await db.one('SELECT COUNT(*)::int AS c FROM request_stats')).c, 2);
  });
});

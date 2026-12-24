'use strict';
// Repeated, simultaneous and half-finished requests leave one correct result.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const test = require('node:test');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');
const { fakeStripe } = require('./support/fakeStripe');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const PASSWORD = 'quiet-harbour-42';

dbTest('one correct result', { timeout: 180000 }, async (t) => {
  const stripe = await fakeStripe();
  t.after(() => stripe.stop());
  const api = await startApiServer(connectionString, { env: { STRIPE_API_BASE: stripe.url } });
  t.after(() => api.stop());
  const { database } = api;
  async function expect(status, method, route, options) {
    const response = await api.call(method, route, options);
    assert.equal(response.status, status, `${method} ${route}: ${JSON.stringify(response.body)}`);
    return response.body.data === undefined ? response.body : response.body.data;
  }
  const root = (await expect(200, 'POST', '/api/admin/login', { body: SUPER_ADMIN })).token;
  let people = 0;
  async function register() {
    people += 1;
    const made = await expect(201, 'POST', '/api/auth/register', {
      headers: { 'X-Forwarded-For': `203.0.113.${people}` }, body: { name: 'Ann', email: `ann${people}@example.test`, password: PASSWORD },
    });
    return { token: made.token, id: made.user.id };
  }

  await t.test('a draw asked for again gives the same cards and stores one reading', async () => {
    const body = { type: 'tarot', question: 'Which way?', requestId: randomUUID(), entropy: 'a'.repeat(64) };
    const first = await expect(201, 'POST', '/api/readings', { body });
    const again = await expect(201, 'POST', '/api/readings', { body: { ...body, entropy: 'b'.repeat(64) } });
    assert.deepEqual(again, first);

    const together = { type: 'gypsy_cross', requestId: randomUUID() };
    const answers = await Promise.all([1, 2, 3, 4].map(() => expect(201, 'POST', '/api/readings', { body: together })));
    for (const answer of answers) assert.deepEqual(answer, answers[0]);
    assert.equal((await database.one("SELECT COUNT(*)::int AS c FROM readings WHERE request_id=$1", [together.requestId])).c, 1);

    // The number names one draw only, and never opens another person's reading.
    await expect(409, 'POST', '/api/readings', { body: { ...body, question: 'Something else?' } });
    const [owner, other] = [await register(), await register()];
    const mine = { type: 'tarot', requestId: randomUUID() };
    await expect(201, 'POST', '/api/readings', { token: owner.token, body: mine });
    await expect(409, 'POST', '/api/readings', { token: other.token, body: mine });
    await expect(409, 'POST', '/api/readings', { body: mine });
    await expect(400, 'POST', '/api/readings', { body: { type: 'tarot', requestId: 'short' } });
    const stored = await database.one('SELECT input_data FROM readings WHERE id=$1', [first.id]);
    assert.deepEqual(stored.input_data, { type: 'tarot', question: 'Which way?' });
  });

  await t.test('orders asked for together are one order', async () => {
    const user = await register();
    const reading = await expect(201, 'POST', '/api/readings', { token: user.token, body: { type: 'tarot' } });
    const ask = (route, body) => Promise.all([1, 2, 3, 4, 5].map(() => api.call('POST', route, { token: user.token, body })));
    for (const [route, body] of [
      ['/api/orders', { readingId: reading.id, tier: 'deep_insights' }],
      ['/api/membership/orders', { level: 'vip', period: 'monthly' }],
    ]) {
      const answers = await ask(route, body);
      assert.ok(answers.every((answer) => [200, 201].includes(answer.status)), JSON.stringify(answers.map((a) => a.body)));
      assert.equal(new Set(answers.map((answer) => answer.body.data.id)).size, 1, `${route} made several orders`);
    }
  });

  await t.test('settings saved from an old copy are refused, not written over newer ones', async () => {
    const seen = await expect(200, 'GET', '/api/admin/settings', { token: root });
    const saved = await expect(200, 'PUT', '/api/admin/settings', { token: root, body: { version: seen.version, tagline: 'First' } });
    assert.equal(saved.settings.version, seen.version + 1);
    const refused = await api.call('PUT', '/api/admin/settings', { token: root, body: { version: seen.version, siteName: 'Second' } });
    assert.equal(refused.status, 409);
    assert.equal(refused.body.details.code, 'SETTINGS_CHANGED');
    const now = await expect(200, 'GET', '/api/admin/settings', { token: root });
    assert.deepEqual([now.tagline, now.siteName], ['First', seen.siteName]);
    assert.equal((await database.one("SELECT value ? 'version' AS kept FROM settings WHERE key='site'")).kept, false);

    const together = await Promise.all(['a', 'b', 'c'].map((name) => api.call('PUT', '/api/admin/settings', {
      token: root, body: { version: now.version, tagline: name },
    })));
    assert.deepEqual(together.map((answer) => answer.status).sort(), [200, 409, 409]);
  });

  await t.test('an account whose Stripe customer is gone can still be deleted', async () => {
    const card = (body) => expect(200, 'PUT', '/api/admin/stripe', { token: root, body: { enabled: true, webhookSecret: 'whsec_test_1234567890', ...body } });
    const customer = (userId, live, customerId) => database.run(
      'INSERT INTO stripe_customers (user_id,livemode,customer_id,created_at) VALUES ($1,$2,$3,$4)', [userId, live, customerId, new Date().toISOString()],
    );
    const remove = (status, user) => expect(status, 'POST', '/api/auth/delete-account', { token: user.token, body: { currentPassword: PASSWORD } });
    const deleted = (path) => stripe.calls.filter((call) => call.method === 'DELETE' && call.path === path).length;
    await card({ mode: 'test', secretKey: 'sk_test_1234567890abcdef' });

    const gone = await register();
    await customer(gone.id, false, 'cus_missing');
    stripe.missingCustomers.add('cus_missing');
    await remove(200, gone);

    // Stripe fails: the account stays usable, and the next try works.
    const unlucky = await register();
    await customer(unlucky.id, false, 'cus_unlucky');
    stripe.failing.add('DELETE /v1/customers/cus_unlucky');
    await remove(409, unlucky);
    await expect(200, 'GET', '/api/readings', { token: unlucky.token });
    stripe.failing.clear();
    await remove(200, unlucky);

    // A live subscription cannot be ended with a test key, so the account waits.
    const live = await register();
    await customer(live.id, true, 'cus_live');
    await remove(409, live);
    assert.equal(deleted('/v1/customers/cus_live'), 0);
    // The other way round nothing is charged: the test customer is left behind.
    const tester = await register();
    await customer(tester.id, false, 'cus_test');
    await card({ mode: 'live', secretKey: ['sk', 'live', '1234567890abcdef'].join('_') });
    await remove(200, tester);
    assert.equal(deleted('/v1/customers/cus_test'), 0);
    await remove(200, live);
    assert.equal(deleted('/v1/customers/cus_live'), 1);
  });

  await t.test('nothing can be bought while the account is being deleted', async () => {
    const user = await register();
    await database.run('UPDATE users SET deleting_at=$1 WHERE id=$2', [new Date().toISOString(), user.id]);
    await expect(409, 'POST', '/api/membership/orders', { token: user.token, body: { level: 'vip', period: 'monthly' } });
    // A deletion that never finished does not lock the account.
    await database.run('UPDATE users SET deleting_at=$1 WHERE id=$2', [new Date(Date.now() - 10 * 60000).toISOString(), user.id]);
    await expect(201, 'POST', '/api/membership/orders', { token: user.token, body: { level: 'vip', period: 'monthly' } });
  });
});

dbTest('old rows are made to fit the new rules', { timeout: 120000 }, async (t) => {
  const { useServiceDatabase } = require('./support/serviceDatabase');
  const { db, initSchema, addUser } = await useServiceDatabase(t, connectionString);
  const userId = await addUser();
  await db.run("UPDATE users SET stripe_customer_id='cus_old' WHERE id=$1", [userId]);
  await db.run("INSERT INTO readings (id,user_id,type,status,created_at,updated_at) VALUES ('rd_old',$1,'tarot','new','2026-01-01','2026-01-01')", [userId]);
  await db.run('DROP INDEX IF EXISTS idx_orders_one_pending_report');
  await db.run('DROP INDEX IF EXISTS idx_orders_one_pending_membership');
  const order = (id, at, code = 'deep_insights_tarot', reading = 'rd_old', status = 'pending') => db.run(
    'INSERT INTO orders (id,user_id,reading_id,product_code,amount_cents,status,livemode,created_at,updated_at) VALUES ($1,$2,$3,$4,1,$5,true,$6,$6)',
    [id, userId, reading, code, status, at],
  );
  await order('o1', '2026-01-01');
  await order('o2', '2026-01-02');
  await order('o3', '2026-01-03', 'deep_insights_tarot', 'rd_old', 'paid');
  await order('m1', '2026-01-01', 'membership_vip_month', null);
  await order('m2', '2026-01-02', 'membership_vip_month', null);
  await initSchema();
  await initSchema();
  assert.deepEqual(
    (await db.all('SELECT id,status FROM orders ORDER BY id')).map((row) => `${row.id}:${row.status}`),
    ['m1:failed', 'm2:pending', 'o1:failed', 'o2:pending', 'o3:paid'],
  );
  assert.deepEqual(await db.all('SELECT user_id,livemode,customer_id FROM stripe_customers'), [{ user_id: userId, livemode: true, customer_id: 'cus_old' }]);
  await assert.rejects(order('o4', '2026-01-04'), /idx_orders_one_pending_report/);
});

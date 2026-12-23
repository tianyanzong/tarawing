'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
// A customer can take their data and leave, and readings nobody claimed expire.
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');
const { purgeAnonymousReadings } = serverRequire('./services/retentionService');

const connectionString = process.env.TEST_DATABASE_URL;
const privacyTest = connectionString ? test : test.skip;

privacyTest('customer data', { timeout: 600000 }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  const { database } = api;

  async function expect(status, method, route, options) {
    const response = await api.call(method, route, options);
    assert.equal(response.status, status, `${method} ${route}: ${JSON.stringify(response.body)}`);
    return response.body.data ?? response.body;
  }

  let caller = 0;
  const from = () => { caller += 1; return { 'X-Forwarded-For': `203.0.113.${caller}` }; };
  const count = async (table, column, value) => (await database.one(
    `SELECT COUNT(*)::int AS c FROM ${table} WHERE ${column}=$1`, [value],
  )).c;

  const root = (await expect(200, 'POST', '/api/admin/login', { body: SUPER_ADMIN })).token;
  await expect(200, 'PUT', '/api/admin/settings', {
    token: root,
    body: {
      currentPassword: SUPER_ADMIN.password, paymentMethods: [{ id: 'qr1', name: 'Test QR', enabled: true, qrImage: 'data:image/png;base64,iVBORw0KGgo=', order: 1 }],
      aiMechanism: { autoGenerateOnPayment: false, endpoints: [] },
    },
  });
  await expect(200, 'PUT', '/api/admin/features', { token: root, body: { consultationsEnabled: true } });

  const PASSWORD = 'quiet-harbour-42';
  async function newUser(email) {
    const data = await expect(201, 'POST', '/api/auth/register', {
      body: { name: 'Priya', email, password: PASSWORD }, headers: from(),
    });
    return { id: data.user.id, token: data.token, email };
  }
  const newReading = (user) => expect(201, 'POST', '/api/readings', {
    token: user.token, body: { type: 'holy_triangle', question: 'Should I move?' },
  });
  async function newOrder(user) {
    const reading = await newReading(user);
    await expect(200, 'POST', `/api/readings/${reading.id}/detail`, { token: user.token });
    const order = await expect(201, 'POST', '/api/orders', {
      token: user.token, body: { readingId: reading.id, tier: 'deep_insights' },
    });
    return { orderId: order.id, readingId: reading.id };
  }
  const submit = (user, orderId) => expect(200, 'POST', `/api/orders/${orderId}/submit-payment`, {
    token: user.token, body: { paymentMethodId: 'qr1', paymentReference: 'BANK-7' },
  });
  const remove = (status, user, password = PASSWORD) => expect(status, 'POST', '/api/auth/delete-account', {
    token: user.token, body: { currentPassword: password },
  });

  await t.test('the export holds the account\'s own data and nothing internal', async () => {
    const user = await newUser('export@example.test');
    const reading = await newReading(user);
    await database.run('UPDATE readings SET admin_notes=$1, deep_insights_draft=$2 WHERE id=$3', ['private note', 'unpublished', reading.id]);
    await expect(201, 'POST', '/api/consultations', { token: user.token, body: { question: 'A question of mine' } });
    await newUser('other@example.test');

    const data = await expect(200, 'GET', '/api/auth/export', { token: user.token });
    assert.equal(data.profile.email, user.email);
    assert.deepEqual(data.readings.map((r) => r.id), [reading.id]);
    assert.equal(data.readings[0].question, 'Should I move?');
    assert.equal(data.consultations[0].question, 'A question of mine');
    assert.doesNotMatch(JSON.stringify(data), /private note|unpublished|other@example|password|tokenVersion|\$2[aby]\$/);
  });

  await t.test('deleting needs the current password', async () => {
    const user = await newUser('careful@example.test');
    await remove(400, user, 'not-the-password');
    assert.equal(await count('users', 'id', user.id), 1);
  });

  await t.test('an account without payments is removed entirely', async () => {
    const user = await newUser('gone@example.test');
    await newOrder(user);
    await expect(201, 'POST', '/api/consultations', { token: user.token, body: { question: 'Remove me too' } });

    await remove(200, user);
    for (const [table, column] of [['users', 'id'], ['readings', 'user_id'], ['orders', 'user_id'], ['notifications', 'user_id']]) {
      assert.equal(await count(table, column, user.id), 0, table);
    }
    assert.equal(await count('consultations', 'question', 'Remove me too'), 0);
    await expect(401, 'GET', '/api/auth/me', { token: user.token });
  });

  await t.test('money still owed stops the deletion', async () => {
    const user = await newUser('waiting@example.test');
    const { orderId } = await newOrder(user);
    await submit(user, orderId);
    await remove(409, user);
    await expect(200, 'POST', `/api/admin/orders/${orderId}/verify-payment`, { token: root });
    await remove(409, user);
    assert.equal(await count('users', 'id', user.id), 1);
  });

  await t.test('a paid account is made anonymous and keeps its order', async () => {
    const user = await newUser('paid@example.test');
    const { orderId, readingId } = await newOrder(user);
    await submit(user, orderId);
    await expect(200, 'POST', `/api/admin/orders/${orderId}/verify-payment`, { token: root });
    await expect(200, 'POST', `/api/admin/readings/${readingId}/deep-insights/save-manual`, {
      token: root, body: { text: 'Delivered.' },
    });

    await remove(200, user);
    const row = await database.one('SELECT name,email,password FROM users WHERE id=$1', [user.id]);
    assert.equal(row.name, 'Deleted account');
    assert.doesNotMatch(row.email, /paid@example/);
    assert.equal(await count('readings', 'user_id', user.id), 0);
    assert.equal(await count('notifications', 'user_id', user.id), 0);
    const order = await database.one('SELECT status,amount_cents,payment_reference FROM orders WHERE id=$1', [orderId]);
    assert.equal(order.status, 'paid');
    assert.ok(order.amount_cents > 0);
    assert.equal(order.payment_reference, 'BANK-7');
    await expect(401, 'GET', '/api/auth/me', { token: user.token });
    await expect(401, 'POST', '/api/auth/login', { body: { email: user.email, password: PASSWORD }, headers: from() });
    await newUser('paid@example.test');
  });

  await t.test('unclaimed readings older than 90 days are removed', async () => {
    const owner = await newUser('keeper@example.test');
    const anonymous = () => expect(201, 'POST', '/api/readings', { body: { type: 'tarot' }, headers: from() });
    const old = await anonymous();
    const recent = await anonymous();
    const owned = await newReading(owner);
    const age = (id, days) => database.run(
      'UPDATE readings SET created_at=$1 WHERE id=$2', [new Date(Date.now() - days * 86400000).toISOString(), id],
    );
    await age(old.id, 91);
    await age(recent.id, 89);
    await age(owned.id, 400);

    await purgeAnonymousReadings(database);
    assert.equal(await count('readings', 'id', old.id), 0);
    assert.equal(await count('readings', 'id', recent.id), 1);
    assert.equal(await count('readings', 'id', owned.id), 1);
  });
});

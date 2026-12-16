'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
// Requests that arrive together must settle an order exactly once.
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');

const connectionString = process.env.TEST_DATABASE_URL;
const concurrencyTest = connectionString ? test : test.skip;

const ROUNDS = 4;

concurrencyTest('payment actions that arrive together', { timeout: 600000 }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  const { database } = api;

  async function expect(status, method, route, options) {
    const response = await api.call(method, route, options);
    assert.equal(response.status, status, `${method} ${route}: ${JSON.stringify(response.body)}`);
    return response.body.data ?? response.body;
  }

  const root = (await expect(200, 'POST', '/api/admin/login', { body: SUPER_ADMIN })).token;
  const customer = (await expect(201, 'POST', '/api/auth/register', {
    body: { name: 'Cora', email: 'cora@example.test', password: 'cora-password' },
  })).token;
  await expect(200, 'PUT', '/api/admin/settings', {
    token: root,
    body: {
      paymentMethods: [{ id: 'qr1', name: 'Test QR', enabled: true, qrImage: 'data:image/png;base64,iVBORw0KGgo=', order: 1 }],
      aiMechanism: { autoGenerateOnPayment: false, endpoints: [] },
    },
  });

  async function pendingOrder() {
    const reading = await expect(201, 'POST', '/api/readings', { token: customer, body: { type: 'holy_triangle' } });
    await expect(200, 'POST', `/api/readings/${reading.id}/detail`, { token: customer });
    const order = await expect(201, 'POST', '/api/orders', {
      token: customer, body: { readingId: reading.id, tier: 'deep_insights' },
    });
    return order.id;
  }

  const submit = (orderId) => api.call('POST', `/api/orders/${orderId}/submit-payment`, {
    token: customer, body: { paymentMethodId: 'qr1' },
  });
  const verify = (orderId) => api.call('POST', `/api/admin/orders/${orderId}/verify-payment`, { token: root });
  const reject = (orderId) => api.call('POST', `/api/admin/orders/${orderId}/reject-payment`, {
    token: root, body: { reason: 'Not received' },
  });

  async function submittedOrder() {
    const orderId = await pendingOrder();
    assert.equal((await submit(orderId)).status, 200);
    return orderId;
  }

  const statusOf = async (orderId) => (await database.one('SELECT status FROM orders WHERE id=$1', [orderId])).status;
  const actionsOn = async (orderId) => (await database.all(
    "SELECT action FROM audit_logs WHERE target=$1 AND action LIKE 'payment.%'", [orderId],
  )).map((row) => row.action);
  const paymentNotices = async () => (await database.one(
    "SELECT COUNT(*)::int AS c FROM notifications WHERE type='payment'",
  )).c;

  await t.test('submitting three times at once records one submission', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const orderId = await pendingOrder();
      const before = await paymentNotices();
      const responses = await Promise.all([submit(orderId), submit(orderId), submit(orderId)]);

      assert.deepEqual(responses.map((r) => r.status), [200, 200, 200]);
      assert.equal(responses.filter((r) => !r.body.data.alreadySubmitted).length, 1);
      assert.equal(await paymentNotices() - before, 1);
    }
  });

  await t.test('verifying three times at once verifies once', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const orderId = await submittedOrder();
      const responses = await Promise.all([verify(orderId), verify(orderId), verify(orderId)]);

      assert.deepEqual(responses.map((r) => r.status), [200, 200, 200]);
      assert.equal(responses.filter((r) => r.body.data.verified).length, 1);
      assert.equal(responses.filter((r) => r.body.data.alreadyVerified).length, 2);
      assert.deepEqual(await actionsOn(orderId), ['payment.verify']);
    }
  });

  await t.test('verifying and rejecting at once lets only one of them through', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const orderId = await submittedOrder();
      const before = await paymentNotices();
      const [verified, rejected] = await Promise.all([verify(orderId), reject(orderId)]);

      assert.deepEqual([verified.status, rejected.status].sort(), [200, 400]);
      const won = verified.status === 200 ? 'payment.verify' : 'payment.reject';
      assert.equal(await statusOf(orderId), verified.status === 200 ? 'paid' : 'failed');
      assert.deepEqual(await actionsOn(orderId), [won]);
      assert.equal(await paymentNotices() - before, won === 'payment.reject' ? 1 : 0);
    }
  });

  await t.test('rejecting three times at once tells the customer once', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const orderId = await submittedOrder();
      const before = await paymentNotices();
      const responses = await Promise.all([reject(orderId), reject(orderId), reject(orderId)]);

      assert.deepEqual(responses.map((r) => r.status).sort(), [200, 400, 400]);
      assert.equal(await paymentNotices() - before, 1);
      assert.deepEqual(await actionsOn(orderId), ['payment.reject']);
    }
  });
});

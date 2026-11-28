'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
// Refunds are recorded by an admin, and a refunded purchase stops counting as paid.
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');

const connectionString = process.env.TEST_DATABASE_URL;
const refundTest = connectionString ? test : test.skip;

const FIXED_CARDS = [
  { position: 'Past', card: { name: 'The Fool', meaning: 'A new beginning.', reversed: false, arcana: 'major', num: 0 } },
];

refundTest('admin refunds', { timeout: 600000 }, async (t) => {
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
    body: { name: 'Rita', email: 'rita@example.test', password: 'rita-password' },
  })).token;
  await expect(200, 'PUT', '/api/admin/settings', {
    token: root,
    body: {
      paymentMethods: [{ id: 'qr1', name: 'Test QR', enabled: true, qrImage: 'data:image/png;base64,iVBORw0KGgo=', order: 1 }],
      aiMechanism: { autoGenerateOnPayment: false, endpoints: [] },
    },
  });

  async function newReading() {
    const reading = await expect(201, 'POST', '/api/readings', { token: customer, body: { type: 'holy_triangle' } });
    await database.run('UPDATE readings SET result_basic=$1 WHERE id=$2', [
      JSON.stringify({ deck: 'tarot', cards: FIXED_CARDS }), reading.id,
    ]);
    return reading.id;
  }

  async function submittedOrder(readingId, tier) {
    const response = await api.call('POST', '/api/orders', { token: customer, body: { readingId, tier } });
    assert.ok([200, 201].includes(response.status), JSON.stringify(response.body));
    const orderId = response.body.data.id;
    await expect(200, 'POST', `/api/orders/${orderId}/submit-payment`, { token: customer, body: { paymentMethodId: 'qr1' } });
    return orderId;
  }

  async function paidOrder(readingId, tier) {
    const orderId = await submittedOrder(readingId, tier);
    await expect(200, 'POST', `/api/admin/orders/${orderId}/verify-payment`, { token: root });
    return orderId;
  }

  const refund = (status, orderId) => expect(status, 'POST', `/api/admin/orders/${orderId}/refund`, { token: root });
  const view = (readingId) => expect(200, 'GET', `/api/readings/${readingId}`, { token: customer });
  const orderStatus = async (orderId) => (await database.one('SELECT status FROM orders WHERE id=$1', [orderId])).status;
  const refundLogs = async (orderId) => database.all(
    "SELECT * FROM audit_logs WHERE action='payment.refund' AND target=$1", [orderId],
  );

  await t.test('customers cannot refund their own orders', async () => {
    const orderId = await paidOrder(await newReading(), 'detail');
    await expect(404, 'POST', `/api/orders/${orderId}/refund`, { token: customer });
    const response = await api.call('POST', `/api/admin/orders/${orderId}/refund`, { token: customer });
    assert.ok([401, 403].includes(response.status), `customer token got ${response.status}`);
    assert.equal(await orderStatus(orderId), 'paid');
  });

  await t.test('a refunded detail order returns the report to unpaid', async () => {
    const readingId = await newReading();
    const orderId = await paidOrder(readingId, 'detail');
    const before = await expect(200, 'GET', '/api/admin/stats', { token: root });

    const result = await refund(200, orderId);
    assert.equal(result.refunded, true);
    assert.equal(result.order.status, 'refunded');

    const after = await view(readingId);
    assert.equal(after.status, 'detail_unpaid');
    assert.equal(after.detailedPaid, false);
    assert.equal(after.detailedUnlocked, true);
    assert.ok(after.detailedReport, 'the text stays readable like any unpaid report');
    assert.equal(after.detailPayment.orderId, null);
    assert.equal(after.detailPayment.orderStatus, 'refunded');
    await expect(200, 'GET', `/api/readings/${readingId}/export-pdf`, { token: customer });
    await expect(400, 'POST', '/api/orders', { token: customer, body: { readingId, tier: 'deep_insights' } });

    const stats = await expect(200, 'GET', '/api/admin/stats', { token: root });
    assert.equal(stats.paidOrders, before.paidOrders - 1);
    assert.equal(stats.revenueCents, before.revenueCents - result.order.amountCents);

    const [log, ...others] = await refundLogs(orderId);
    assert.equal(others.length, 0);
    assert.equal(log.admin_name, SUPER_ADMIN.username);
    assert.equal(log.meta.amountCents, result.order.amountCents);
    assert.equal(log.meta.productCode, result.order.productCode);
    assert.equal(log.meta.userId, result.order.userId);

    const notices = await expect(200, 'GET', '/api/notifications', { token: customer });
    assert.ok(notices.some((notice) => /refunded/i.test(notice.message)));
  });

  await t.test('a refunded report can be bought again', async () => {
    const readingId = await newReading();
    const first = await paidOrder(readingId, 'detail');
    await refund(200, first);

    const second = await paidOrder(readingId, 'detail');
    assert.notEqual(second, first);
    assert.equal((await view(readingId)).detailedPaid, true);
  });

  await t.test('only a paid, listed order can be refunded, and only once', async () => {
    const orderId = await submittedOrder(await newReading(), 'detail');
    await refund(400, orderId);
    await refund(404, 'missing');
    await expect(200, 'POST', `/api/admin/orders/${orderId}/verify-payment`, { token: root });

    await expect(200, 'DELETE', `/api/admin/orders/${orderId}`, { token: root });
    await refund(404, orderId);
    await expect(200, 'POST', `/api/admin/orders/${orderId}/restore`, { token: root });

    await refund(200, orderId);
    await refund(400, orderId);
    assert.equal((await refundLogs(orderId)).length, 1);
  });

  await t.test('simultaneous refunds are recorded once', async () => {
    const orderId = await paidOrder(await newReading(), 'detail');
    const url = `/api/admin/orders/${orderId}/refund`;
    const responses = await Promise.all(Array.from({ length: 4 }, () => api.call('POST', url, { token: root })));
    assert.deepEqual(responses.map((r) => r.status).sort(), [200, 400, 400, 400]);
    assert.equal((await refundLogs(orderId)).length, 1);
  });

  await t.test('Deep Insights must be refunded before the detail order', async () => {
    const readingId = await newReading();
    const detail = await paidOrder(readingId, 'detail');
    const deep = await paidOrder(readingId, 'deep_insights');
    await expect(200, 'POST', `/api/admin/readings/${readingId}/deep-insights/save-manual`, { token: root, body: { text: 'Insight' } });

    const refused = await refund(400, detail);
    assert.match(refused.error, /Deep Insights/);
    assert.equal(await orderStatus(detail), 'paid');
    assert.equal((await view(readingId)).status, 'detail_paid');
    assert.equal((await refundLogs(detail)).length, 0);

    await refund(200, deep);
    const after = await view(readingId);
    assert.equal(after.detailedPaid, true);
    assert.deepEqual(after.deepInsights, {
      ordered: false, paid: false, ready: false, pending: false,
      submitted: false, report: null, orderId: null, orderStatus: 'refunded',
    });
    await expect(402, 'GET', `/api/readings/${readingId}/export-pdf?tier=deep_insights`, { token: customer });
    await expect(402, 'POST', `/api/admin/readings/${readingId}/deep-insights/save-manual`, { token: root, body: { text: 'x' } });
    const queue = await expect(200, 'GET', '/api/admin/deep-insights-queue', { token: root });
    assert.ok(!queue.some((row) => row.orderId === deep));

    await refund(200, detail);
    assert.equal((await view(readingId)).status, 'detail_unpaid');
  });

  await t.test('refunding a double payment leaves the report paid', async () => {
    const readingId = await newReading();
    const first = await paidOrder(readingId, 'detail');
    const duplicate = await paidOrder(readingId, 'detail');
    await paidOrder(readingId, 'deep_insights');

    await refund(200, duplicate);
    assert.equal((await view(readingId)).status, 'detail_paid');
    await refund(400, first);
  });

  await t.test('Deep Insights awaiting verification cannot be verified after a detail refund', async () => {
    const readingId = await newReading();
    const detail = await paidOrder(readingId, 'detail');
    const deep = await submittedOrder(readingId, 'deep_insights');
    await refund(200, detail);

    await expect(400, 'POST', `/api/admin/orders/${deep}/verify-payment`, { token: root });
    assert.equal(await orderStatus(deep), 'deep_insights_tobepaid');
    await expect(200, 'POST', `/api/admin/orders/${deep}/reject-payment`, { token: root });
  });

  await t.test('a detail refund and a Deep Insights verification cannot both succeed', async () => {
    for (let round = 0; round < 5; round += 1) {
      const readingId = await newReading();
      const detail = await paidOrder(readingId, 'detail');
      const deep = await submittedOrder(readingId, 'deep_insights');

      const responses = await Promise.all([
        api.call('POST', `/api/admin/orders/${detail}/refund`, { token: root }),
        api.call('POST', `/api/admin/orders/${deep}/verify-payment`, { token: root }),
      ]);
      assert.deepEqual(
        responses.map((r) => r.status).sort(), [200, 400],
        JSON.stringify(responses.map((r) => r.body)),
      );
    }
  });

  await t.test('an order whose reading was deleted can still be refunded', async () => {
    const readingId = await newReading();
    const orderId = await paidOrder(readingId, 'detail');
    await expect(200, 'DELETE', `/api/readings/${readingId}`, { token: customer });
    await refund(200, orderId);
    assert.equal(await orderStatus(orderId), 'refunded');
  });
});

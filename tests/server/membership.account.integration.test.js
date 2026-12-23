'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
// Memberships belong in a customer's data copy and go with the account; payments stay.
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const PASSWORD = 'quiet-harbour-42';

dbTest('memberships are exported and removed with the account', { timeout: 600000 }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  const { database } = api;
  async function expect(status, method, route, options) {
    const response = await api.call(method, route, options);
    assert.equal(response.status, status, `${method} ${route}: ${JSON.stringify(response.body)}`);
    return response.body.data === undefined ? response.body : response.body.data;
  }
  const root = (await expect(200, 'POST', '/api/admin/login', { body: SUPER_ADMIN })).token;
  await expect(200, 'PUT', '/api/admin/settings', {
    token: root,
    body: { currentPassword: SUPER_ADMIN.password, paymentMethods: [{ id: 'qr1', name: 'Test QR', enabled: true, qrImage: 'data:image/png;base64,iVBORw0KGgo=', order: 1 }] },
  });
  const registered = await expect(201, 'POST', '/api/auth/register', {
    body: { name: 'Dana', email: 'dana@example.test', password: PASSWORD },
  });
  const token = registered.token;
  const userId = registered.user.id;

  await expect(200, 'POST', '/api/membership/trial', { token });
  const order = await expect(201, 'POST', '/api/membership/orders', { token, body: { level: 'vip', period: 'monthly' } });
  await expect(200, 'POST', `/api/orders/${order.id}/submit-payment`, { token, body: { paymentMethodId: 'qr1' } });

  // A payment being checked blocks removal, as for any order.
  const blocked = await api.call('POST', '/api/auth/delete-account', { token, body: { currentPassword: PASSWORD } });
  assert.equal(blocked.status, 409);
  assert.match(blocked.body.error, /payment is being verified/);
  await expect(200, 'POST', `/api/admin/orders/${order.id}/verify-payment`, { token: root });

  const copy = await expect(200, 'GET', '/api/auth/export', { token });
  assert.equal(copy.memberships.length, 2);
  assert.deepEqual(copy.memberships.map((row) => row.source).sort(), ['purchase', 'trial']);
  for (const row of copy.memberships) {
    assert.deepEqual(Object.keys(row).sort(), ['createdAt', 'endsAt', 'level', 'source', 'startsAt']);
  }
  assert.ok(copy.orders.some((o) => o.productCode === 'membership_vip_monthly' && o.status === 'paid'));

  await expect(200, 'POST', '/api/auth/delete-account', { token, body: { currentPassword: PASSWORD } });
  assert.equal((await database.one('SELECT COUNT(*)::int AS c FROM memberships WHERE user_id=$1', [userId])).c, 0);
  const kept = await database.one('SELECT status,user_id FROM orders WHERE id=$1', [order.id]);
  assert.deepEqual(kept, { status: 'paid', user_id: userId });
  assert.equal((await database.one('SELECT name FROM users WHERE id=$1', [userId])).name, 'Deleted account');

  // With no payment on record the account and its trial simply go.
  const other = await expect(201, 'POST', '/api/auth/register', {
    body: { name: 'Eli', email: 'eli@example.test', password: PASSWORD },
  });
  await expect(200, 'POST', '/api/membership/trial', { token: other.token });
  await expect(200, 'POST', '/api/auth/delete-account', { token: other.token, body: { currentPassword: PASSWORD } });
  assert.equal((await database.one('SELECT COUNT(*)::int AS c FROM memberships WHERE user_id=$1', [other.user.id])).c, 0);
  assert.equal(await database.one('SELECT 1 FROM users WHERE id=$1', [other.user.id]), null);
});

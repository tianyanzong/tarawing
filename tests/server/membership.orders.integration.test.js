'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
// A membership is bought with an order an admin verifies, like any manual payment.
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const PASSWORD = 'quiet-harbour-42';
const DAY = 24 * 60 * 60 * 1000;

dbTest('buying a membership: order, verification, rejection and refund', { timeout: 600000 }, async (t) => {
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
  const register = async (email) => (await expect(201, 'POST', '/api/auth/register', {
    body: { name: 'Mem', email, password: PASSWORD },
  })).token;
  const token = await register('buyer@example.test');
  const other = await register('other@example.test');
  const submit = (orderId, who = token) => api.call('POST', `/api/orders/${orderId}/submit-payment`, {
    token: who, body: { paymentMethodId: 'qr1', paymentReference: 'BANK-1' },
  });
  const verify = (orderId) => api.call('POST', `/api/admin/orders/${orderId}/verify-payment`, { token: root });
  const status = () => expect(200, 'GET', '/api/membership', { token });

  const start = await status();
  assert.equal(start.level, 'normal');
  assert.equal(start.plans.vip.yearlyCents, 14900);
  await expect(401, 'GET', '/api/membership');

  // Bad plans are refused; the price is the admin's plan price.
  await expect(400, 'POST', '/api/membership/orders', { token, body: { level: 'normal', period: 'yearly' } });
  await expect(400, 'POST', '/api/membership/orders', { token, body: { level: 'vip', period: 'weekly' } });
  await expect(400, 'POST', '/api/membership/orders', { token, body: { level: 'vip', period: 'yearly', amountCents: 1 } });
  const created = await expect(201, 'POST', '/api/membership/orders', { token, body: { level: 'vip', period: 'yearly' } });
  assert.equal(created.amountCents, 14900);
  assert.equal(created.productCode, 'membership_vip_yearly');
  assert.equal(created.readingId, null);
  const reused = await api.call('POST', '/api/membership/orders', { token, body: { level: 'vip', period: 'yearly' } });
  assert.equal(reused.status, 200);
  assert.equal(reused.body.data.id, created.id);

  // Nobody else can submit it, and it does nothing before an admin verifies it.
  assert.equal((await submit(created.id, other)).status, 404);
  const submitted = await submit(created.id);
  assert.equal(submitted.status, 200, JSON.stringify(submitted.body));
  assert.equal(submitted.body.data.status, 'membership_tobepaid');
  assert.equal((await status()).level, 'normal');
  const waiting = await expect(200, 'GET', '/api/admin/orders?status=to_verify', { token: root });
  assert.ok(waiting.items.some((o) => o.id === created.id), 'it waits in the admin verification list');
  assert.equal((await submit(created.id)).body.data.alreadySubmitted, true);

  // Verified once, however many times and however together.
  const verifies = await Promise.all([verify(created.id), verify(created.id), verify(created.id)]);
  assert.ok(verifies.every((r) => r.status === 200), JSON.stringify(verifies.map((r) => r.body)));
  const bought = await status();
  assert.equal(bought.level, 'vip');
  assert.equal(bought.source, 'purchase');
  const length = (Date.parse(bought.endsAt) - Date.now()) / DAY;
  assert.ok(length > 364.9 && length <= 365, `a year, got ${length}`);
  assert.equal((await database.one('SELECT COUNT(*)::int AS c FROM memberships WHERE order_id=$1', [created.id])).c, 1);
  assert.equal((await database.one("SELECT COUNT(*)::int AS c FROM audit_logs WHERE action='payment.verify' AND target=$1", [created.id])).c, 1);

  // A rejected payment gives nothing, and may be submitted again.
  const second = await expect(201, 'POST', '/api/membership/orders', { token: other, body: { level: 'advanced', period: 'monthly' } });
  assert.equal(second.amountCents, 899);
  await submit(second.id, other);
  await expect(200, 'POST', `/api/admin/orders/${second.id}/reject-payment`, { token: root, body: { reason: 'Not received' } });
  assert.equal((await expect(200, 'GET', '/api/membership', { token: other })).level, 'normal');
  assert.equal((await database.one('SELECT status FROM orders WHERE id=$1', [second.id])).status, 'failed');
  assert.equal((await submit(second.id, other)).status, 200);

  // A refund ends only the period the order bought.
  const user = await database.one("SELECT id FROM users WHERE email='other@example.test'");
  await database.run(
    `INSERT INTO memberships (id,user_id,level,source,starts_at,ends_at,created_at) VALUES ('mem_gift',$1,'advanced','admin',$2,$3,$2)`,
    [user.id, new Date(Date.now() - DAY).toISOString(), new Date(Date.now() + 20 * DAY).toISOString()],
  );
  await verify(second.id);
  const buyerOrder = await expect(201, 'POST', '/api/membership/orders', { token: other, body: { level: 'vip', period: 'monthly' } });
  await submit(buyerOrder.id, other);
  await verify(buyerOrder.id);
  assert.equal((await expect(200, 'GET', '/api/membership', { token: other })).level, 'vip');
  await expect(200, 'POST', `/api/admin/orders/${buyerOrder.id}/refund`, { token: root });
  const after = await expect(200, 'GET', '/api/membership', { token: other });
  assert.equal(after.level, 'advanced', 'the other advanced periods still stand');
  await expect(400, 'POST', `/api/admin/orders/${buyerOrder.id}/refund`, { token: root });

  // A plan priced at 0 cannot be bought.
  await database.run(
    `INSERT INTO settings (key,value,updated_at) VALUES ('membership',$1,$2) ON CONFLICT (key) DO UPDATE SET value=$1, updated_at=$2`,
    [JSON.stringify({ plans: { advanced: { monthlyCents: 0 } } }), new Date().toISOString()],
  );
  await expect(400, 'POST', '/api/membership/orders', { token, body: { level: 'advanced', period: 'monthly' } });

  // Trial over HTTP: once.
  await expect(200, 'POST', '/api/membership/trial', { token: await register('trial@example.test'), body: {} });
  const trialist = await register('trial2@example.test');
  const trial = await expect(200, 'POST', '/api/membership/trial', { token: trialist, body: {} });
  assert.equal(trial.level, 'advanced');
  assert.equal(trial.trialUsed, true);
  await expect(400, 'POST', '/api/membership/trial', { token: trialist, body: {} });
});

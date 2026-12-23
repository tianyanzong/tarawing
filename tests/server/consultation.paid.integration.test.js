'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
// A consultation is a paid product: the question reaches an admin once it is paid for.
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const PASSWORD = 'quiet-harbour-42';
const DAY = 24 * 60 * 60 * 1000;

dbTest('a consultation waits for payment before an admin sees it', { timeout: 600000 }, async (t) => {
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
    body: { name: 'Cons', email, password: PASSWORD },
  })).token;
  const alice = await register('alice@example.test');
  const ask = (token, question = 'Should I move abroad?') => api.call('POST', '/api/consultations', { token, body: { question } });
  const submit = (orderId, token) => api.call('POST', `/api/orders/${orderId}/submit-payment`, { token, body: { paymentMethodId: 'qr1' } });
  const verify = (orderId) => api.call('POST', `/api/admin/orders/${orderId}/verify-payment`, { token: root });
  const adminList = () => expect(200, 'GET', '/api/admin/consultations', { token: root });
  const deleteAccount = (token) => api.call('POST', '/api/auth/delete-account', { token, body: { currentPassword: PASSWORD } });

  assert.equal((await ask(alice)).status, 404, 'closed until a super admin opens it');
  await expect(200, 'PUT', '/api/admin/features', { token: root, body: { consultationsEnabled: true } });

  const count = async (table) => (await database.one(`SELECT COUNT(*)::int AS c FROM ${table}`)).c;
  const [consultsBefore, ordersBefore] = [await count('consultations'), await count('orders')];
  const crisis = await ask(alice, 'I want to kill myself');
  assert.equal(crisis.status, 422);
  assert.deepEqual([await count('consultations'), await count('orders')], [consultsBefore, ordersBefore]);

  const asked = await ask(alice);
  assert.equal(asked.status, 201);
  const { id, orderId, amountCents } = asked.body.data;
  assert.equal(asked.body.data.status, 'awaiting_payment');
  assert.equal(amountCents, 4900);
  const order = await database.one('SELECT * FROM orders WHERE id=$1', [orderId]);
  assert.deepEqual([order.product_code, order.reading_id, order.amount_cents, order.status], ['consultation', null, 4900, 'pending']);
  const demo = (await adminList()).length;
  assert.ok(!(await adminList()).some((row) => row.id === id), 'unpaid questions are not in the admin list');
  const mine = (await expect(200, 'GET', '/api/consultations', { token: alice }))[0];
  assert.deepEqual([mine.status, mine.orderId, mine.amountCents], ['awaiting_payment', orderId, 4900]);
  await expect(409, 'POST', `/api/admin/consultations/${id}/reply`, { token: root, body: { reply: 'Too early' } });

  // Submitted payment: still not visible, and the account cannot be removed meanwhile.
  assert.equal((await submit(orderId, alice)).body.data.status, 'consultation_tobepaid');
  assert.ok(!(await adminList()).some((row) => row.id === id));
  assert.equal((await deleteAccount(alice)).status, 409);

  assert.equal((await verify(orderId)).status, 200);
  assert.equal((await verify(orderId)).status, 200, 'verifying twice changes nothing');
  const listed = await adminList();
  assert.deepEqual(listed.filter((row) => row.id === id).map((row) => row.status), ['open']);
  assert.equal(listed.length, demo + 1);
  await expect(200, 'POST', `/api/admin/consultations/${id}/reply`, { token: root, body: { reply: 'Yes' } });
  assert.equal((await expect(200, 'GET', '/api/consultations', { token: alice }))[0].status, 'answered');

  // Turned down: the question keeps waiting, and a second try is possible.
  const second = (await ask(alice, 'And next year?')).body.data;
  await submit(second.orderId, alice);
  await expect(200, 'POST', `/api/admin/orders/${second.orderId}/reject-payment`, { token: root, body: { reason: 'Nothing arrived' } });
  assert.equal((await database.one('SELECT status FROM consultations WHERE id=$1', [second.id])).status, 'awaiting_payment');
  assert.equal((await submit(second.orderId, alice)).status, 200);
  await verify(second.orderId);
  assert.equal((await adminList()).length, demo + 2);
  // Paid and not yet answered: the account stays until it is.
  assert.equal((await deleteAccount(alice)).status, 409);

  // Free for a VIP whose discount is 100: open at once, with a paid order of 0 on record.
  const vip = await register('vip@example.test');
  const user = await database.one("SELECT id FROM users WHERE email='vip@example.test'");
  await database.run(
    `INSERT INTO memberships (id,user_id,level,source,starts_at,ends_at,created_at) VALUES ('mem_v',$1,'vip','admin',$2,$3,$2)`,
    [user.id, new Date(Date.now() - DAY).toISOString(), new Date(Date.now() + 30 * DAY).toISOString()],
  );
  await database.run(
    `INSERT INTO settings (key,value,updated_at) VALUES ('membership',$1,$2)`,
    [JSON.stringify({ discounts: { vip: { consultation: 100 } } }), new Date().toISOString()],
  );
  const free = await ask(vip, 'Free for me?');
  assert.equal(free.status, 201);
  assert.deepEqual([free.body.data.status, free.body.data.amountCents], ['open', 0]);
  const freeOrder = await database.one('SELECT status,amount_cents,list_price_cents,discount_percent FROM orders WHERE id=$1', [free.body.data.orderId]);
  assert.deepEqual(freeOrder, { status: 'paid', amount_cents: 0, list_price_cents: 4900, discount_percent: 100 });
  assert.equal((await adminList()).length, demo + 3);
});

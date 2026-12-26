'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
// Suspended accounts, old links, weak passwords, the admin audit trail and the
// PDF export limit.
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');
const { createAuthToken } = serverRequire('./services/authTokenService');

const connectionString = process.env.TEST_DATABASE_URL;
const hardeningTest = connectionString ? test : test.skip;

hardeningTest('accounts and audit', { timeout: 600000 }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  const { database } = api;

  async function expect(status, method, route, options) {
    const response = await api.call(method, route, options);
    assert.equal(response.status, status, `${method} ${route}: ${JSON.stringify(response.body)}`);
    return response.body.data ?? response.body;
  }

  // Each caller gets an address of its own, so sign-in limits stay out of the way.
  let caller = 0;
  const from = () => { caller += 1; return { 'X-Forwarded-For': `203.0.113.${caller}` }; };

  const root = (await expect(200, 'POST', '/api/admin/login', { body: SUPER_ADMIN })).token;
  const asRoot = (status, method, route, body) => expect(status, method, route, { token: root, body });

  async function newUser(email, password = 'quiet-harbour-42') {
    const data = await expect(201, 'POST', '/api/auth/register', {
      body: { name: 'Uma', email, password }, headers: from(),
    });
    return { id: data.user.id, token: data.token, email, password };
  }

  const resetWith = (status, token, newPassword = 'another-harbour-7') => expect(status, 'POST', '/api/auth/reset-password', {
    body: { token, newPassword }, headers: from(),
  });

  await t.test('a suspended account draws as an anonymous visitor', async () => {
    const user = await newUser('banned@example.test');
    await asRoot(200, 'POST', `/api/admin/users/${user.id}/role`, { role: 'banned_perm' });
    const reading = await expect(201, 'POST', '/api/readings', { token: user.token, body: { type: 'tarot' } });
    const row = await database.one('SELECT user_id FROM readings WHERE id=$1', [reading.id]);
    assert.equal(row.user_id, null);
  });

  await t.test('a password change ends the reset links sent before it', async () => {
    const user = await newUser('change@example.test');
    const { token } = await createAuthToken(database, user.id, 'password_reset');
    await expect(200, 'POST', '/api/auth/change-password', {
      token: user.token, body: { currentPassword: user.password, newPassword: 'another-harbour-7' },
    });
    await resetWith(400, token);
  });

  await t.test('an email change ends the links sent to the old address', async () => {
    const user = await newUser('old@example.test');
    const reset = await createAuthToken(database, user.id, 'password_reset');
    const verify = await createAuthToken(database, user.id, 'email_verification');
    await expect(200, 'PUT', '/api/auth/me', {
      token: user.token, body: { email: 'new@example.test', currentPassword: user.password },
    });
    await resetWith(400, reset.token);
    await expect(400, 'POST', '/api/auth/verify-email', { body: { token: verify.token } });
  });

  await t.test('short and common passwords are refused; older ones still sign in', async () => {
    for (const password of ['seven77', 'password', 'Password123', '12345678']) {
      await expect(400, 'POST', '/api/auth/register', {
        body: { name: 'Uma', email: 'weak@example.test', password }, headers: from(),
      });
    }
    const user = await newUser('policy@example.test');
    await expect(400, 'POST', '/api/auth/change-password', {
      token: user.token, body: { currentPassword: user.password, newPassword: 'iloveyou' },
    });
    const { token } = await createAuthToken(database, user.id, 'password_reset');
    await resetWith(400, token, 'seven77');
    // Sign-in does not apply the rule, so a six-character password set earlier works.
    const bcrypt = serverRequire('bcryptjs');
    await database.run('UPDATE users SET password=$1 WHERE id=$2', [await bcrypt.hash('abc123', 4), user.id]);
    await expect(200, 'POST', '/api/auth/login', { body: { email: user.email, password: 'abc123' }, headers: from() });
  });

  await t.test('admin actions are written to the audit log', async () => {
    const actions = async (target) => (await database.all(
      'SELECT action, admin_name FROM audit_logs WHERE target=$1 ORDER BY created_at, action', [target],
    )).map((row) => {
      assert.equal(row.admin_name, SUPER_ADMIN.username, row.action);
      return row.action;
    });

    const helper = await asRoot(201, 'POST', '/api/admin/admins', {
      username: 'helper', password: 'helper-password-1', currentPassword: SUPER_ADMIN.password,
    });
    await asRoot(200, 'DELETE', `/api/admin/admins/${helper.id}`, { currentPassword: SUPER_ADMIN.password });
    assert.deepEqual(await actions(helper.id), ['admin.create', 'admin.delete']);

    const user = await newUser('audited@example.test');
    await asRoot(200, 'POST', `/api/admin/users/${user.id}/role`, { role: 'banned_temp' });
    await asRoot(200, 'DELETE', `/api/admin/users/${user.id}`);
    assert.deepEqual(await actions(user.id), ['user.role', 'user.delete']);

    const article = await asRoot(201, 'POST', '/api/admin/articles', {
      title: 'T', slug: 'audited', category: 'tarot', body: 'B',
    });
    await asRoot(200, 'DELETE', `/api/admin/articles/${article.id}`);
    assert.deepEqual(await actions(article.id), ['content.article.save', 'content.article.delete']);

    const faq = await asRoot(201, 'POST', '/api/admin/faq', { question: 'Q', answer: 'A' });
    await asRoot(200, 'DELETE', `/api/admin/faq/${faq.id}`);
    assert.deepEqual(await actions(faq.id), ['content.faq.create', 'content.faq.delete']);

    const buyer = await newUser('buyer@example.test');
    await asRoot(200, 'PUT', '/api/admin/settings', {
      currentPassword: SUPER_ADMIN.password, paymentMethods: [{ id: 'qr1', name: 'Test QR', enabled: true, qrImage: 'data:image/png;base64,iVBORw0KGgo=', order: 1 }],
      aiMechanism: { autoGenerateOnPayment: false, endpoints: [] },
    });
    const reading = await expect(201, 'POST', '/api/readings', { token: buyer.token, body: { type: 'holy_triangle' } });
    await expect(200, 'POST', `/api/readings/${reading.id}/detail`, { token: buyer.token });
    const order = await expect(201, 'POST', '/api/orders', {
      token: buyer.token, body: { readingId: reading.id, tier: 'deep_insights' },
    });
    await asRoot(200, 'DELETE', `/api/admin/orders/${order.id}`);
    await asRoot(200, 'POST', `/api/admin/orders/${order.id}/restore`);
    assert.deepEqual(await actions(order.id), ['order.remove', 'order.restore']);

    await expect(200, 'POST', `/api/orders/${order.id}/submit-payment`, { token: buyer.token, body: { paymentMethodId: 'qr1' } });
    await asRoot(200, 'POST', `/api/admin/orders/${order.id}/verify-payment`);
    await asRoot(200, 'POST', `/api/admin/readings/${reading.id}/deep-insights/save-manual`, { text: 'Written by hand.' });
    assert.deepEqual(await actions(reading.id), ['report.publish']);
  });

  await t.test('PDF export is limited for one address', async () => {
    const user = await newUser('export@example.test');
    const headers = from();
    const call = () => api.call('GET', '/api/readings/rd_missing/export-pdf', { token: user.token, headers });
    for (let i = 0; i < 20; i += 1) assert.equal((await call()).status, 404);
    assert.equal((await call()).status, 429);
  });
});

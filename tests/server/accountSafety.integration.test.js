'use strict';
// What a stolen sign-in, a low-privilege admin or a single click can do.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');

const connectionString = process.env.TEST_DATABASE_URL;
const safetyTest = connectionString ? test : test.skip;

let address = 0;
// The server trusts one proxy: each call gets its own address unless one is given,
// so only the limit under test can refuse it.
const nextAddress = () => `198.51.100.${(address += 1) % 250}`;

safetyTest('accounts, stored secrets and records are protected', { timeout: 300000 }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  const { database } = api;
  const call = (method, route, { ip, ...options } = {}) => api.call(method, route, {
    ...options, headers: { 'X-Forwarded-For': ip || nextAddress() },
  });
  const adminLogin = (username, password, ip) => call('POST', '/api/admin/login', { body: { username, password }, ip });
  const root = (await adminLogin(SUPER_ADMIN.username, SUPER_ADMIN.password)).body.data.token;
  const register = async (email) => (await call('POST', '/api/auth/register', {
    body: { name: 'Sam', email, password: 'first-password' },
  })).body.data;

  await t.test('changing the email address needs the password', async () => {
    const { token } = await register('sam@example.test');
    const put = (body) => call('PUT', '/api/auth/me', { token, body });
    assert.equal((await put({ email: 'thief@example.test' })).status, 400);
    assert.equal((await put({ email: 'thief@example.test', currentPassword: 'wrong-password' })).status, 400);
    assert.equal((await call('GET', '/api/auth/me', { token })).body.data.email, 'sam@example.test');
    const moved = await put({ email: 'sam2@example.test', currentPassword: 'first-password' });
    assert.equal(moved.status, 200, JSON.stringify(moved.body));
    assert.equal(moved.body.data.email, 'sam2@example.test');
    // Sending the unchanged address back with a new name needs no password.
    assert.equal((await put({ name: 'Sam B', email: 'sam2@example.test' })).status, 200);
  });

  await t.test('a new admin password is at least 12 characters', async () => {
    const make = (password) => call('POST', '/api/admin/admins', {
      token: root, body: { username: 'helper', password, role: 'admin', permissions: ['settings'], currentPassword: SUPER_ADMIN.password },
    });
    assert.equal((await make('123456')).status, 400);
    assert.equal((await make('helper-password-1')).status, 201);
  });

  await t.test('an admin changes their own password, ending other sign-ins', async () => {
    const first = (await adminLogin('helper', 'helper-password-1')).body.data.token;
    const second = (await adminLogin('helper', 'helper-password-1')).body.data.token;
    const change = (body) => call('POST', '/api/admin/change-password', { token: first, body });
    assert.equal((await call('POST', '/api/admin/change-password', { body: {} })).status, 401);
    assert.equal((await change({ currentPassword: 'nope', newPassword: 'helper-password-2' })).status, 400);
    assert.equal((await change({ currentPassword: 'helper-password-1', newPassword: 'short' })).status, 400);
    const changed = await change({ currentPassword: 'helper-password-1', newPassword: 'helper-password-2' });
    assert.equal(changed.status, 200, JSON.stringify(changed.body));
    assert.equal((await call('GET', '/api/admin/me', { token: second })).status, 401);
    assert.equal((await call('GET', '/api/admin/me', { token: changed.body.data.token })).status, 200);
    assert.equal((await adminLogin('helper', 'helper-password-2')).status, 200);
  });

  await t.test('guessing one admin name from many addresses locks nobody out', async () => {
    const statuses = [];
    for (let i = 0; i < 11; i += 1) statuses.push((await adminLogin('guessed-name', `guess-${i}`)).status);
    assert.ok(statuses.every((status) => status === 401), statuses.join());
    assert.equal((await adminLogin(SUPER_ADMIN.username, SUPER_ADMIN.password)).status, 200);
  });

  await t.test('a stored AI key never follows a new provider address', async () => {
    const endpoint = (over) => ({
      aiMechanism: {
        autoGenerateOnPayment: false,
        endpoints: [{
          id: 'ai', name: 'AI', adapter: 'openai_compatible', model: 'm', enabled: true, order: 0,
          baseUrl: 'https://provider.example/v1', ...over,
        }],
      },
    });
    const save = (body) => call('PUT', '/api/admin/settings', { token: root, body: { currentPassword: SUPER_ADMIN.password, ...body } });
    const stored = async () => (await database.one("SELECT value FROM settings WHERE key='site'"))
      .value.aiMechanism.endpoints[0];

    assert.equal((await save(endpoint({ apiKey: 'secret-key' }))).status, 200);
    for (const enabled of [true, false]) {
      const moved = await save(endpoint({ baseUrl: 'https://attacker.example/v1', enabled }));
      assert.equal(moved.status, 400);
      assert.match(moved.body.error, /API key again/);
    }
    assert.equal((await stored()).baseUrl, 'https://provider.example/v1');
    assert.equal((await save(endpoint({ model: 'other' }))).status, 200, 'same address keeps the key');
    assert.equal((await save(endpoint({ baseUrl: 'https://new.example/v1', apiKey: 'new-key' }))).status, 200);
  });

  await t.test('a stored mail password never follows a new mail server', async () => {
    const smtp = (over) => ({
      smtp: {
        enabled: true, host: 'mail.example', port: 587, secure: false, username: 'u',
        fromName: 'Tarawing', fromEmail: 'hi@example.test', replyTo: '',
        publicSiteUrl: 'https://example.test', ...over,
      },
    });
    const save = (body) => call('PUT', '/api/admin/settings', { token: root, body: { currentPassword: SUPER_ADMIN.password, ...body } });
    assert.equal((await save(smtp({ password: 'mail-secret' }))).status, 200);
    for (const change of [{ host: 'attacker.example' }, { port: 2525 }, { secure: true }]) {
      const moved = await save(smtp(change));
      assert.equal(moved.status, 400, JSON.stringify(change));
      assert.match(moved.body.error, /password again/);
    }
    assert.equal((await save(smtp({ fromName: 'Renamed' }))).status, 200);
    assert.equal((await save(smtp({ host: 'mail2.example', password: 'another' }))).status, 200);
  });

  await t.test('a user with payment records cannot be deleted', async () => {
    const buyer = (await register('buyer@example.test')).user;
    const browser = (await register('browser@example.test')).user;
    const order = (id, userId, status) => database.run(
      `INSERT INTO orders (id,user_id,product_code,amount_cents,status,created_at,updated_at)
       VALUES ($1,$2,'deep_insights_tarot',500,$3,'2026-01-01','2026-01-01')`,
      [id, userId, status],
    );
    await order('ord_paid', buyer.id, 'paid');
    await order('ord_pending', browser.id, 'pending');

    const refused = await call('DELETE', `/api/admin/users/${buyer.id}`, { token: root });
    assert.equal(refused.status, 409);
    assert.match(refused.body.error, /payment records/);
    assert.ok(await database.one("SELECT id FROM orders WHERE id='ord_paid'"));
    assert.equal((await call('DELETE', `/api/admin/users/${browser.id}`, { token: root })).status, 200);
  });
});

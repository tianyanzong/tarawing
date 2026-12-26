'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
// Admin side of memberships: prices and discounts, and gifting a membership.
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;

dbTest('admins set membership prices and discounts and gift memberships', { timeout: 600000 }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  const { database } = api;
  async function expect(status, method, route, options) {
    const response = await api.call(method, route, options);
    assert.equal(response.status, status, `${method} ${route}: ${JSON.stringify(response.body)}`);
    return response.body.data === undefined ? response.body : response.body.data;
  }
  const root = (await expect(200, 'POST', '/api/admin/login', { body: SUPER_ADMIN })).token;
  const scopedAdmin = async (permissions) => {
    const admin = await expect(201, 'POST', '/api/admin/admins', {
      token: root,
      body: {
        username: `only-${permissions.join('-') || 'none'}`, password: 'scoped-password', role: 'admin', permissions,
        currentPassword: SUPER_ADMIN.password,
      },
    });
    const login = await expect(200, 'POST', '/api/admin/login', { body: { username: admin.username, password: 'scoped-password' } });
    return login.token;
  };
  const settingsAdmin = await scopedAdmin(['settings']);
  const usersAdmin = await scopedAdmin(['users']);
  const nobody = await scopedAdmin(['content']);

  await expect(401, 'GET', '/api/admin/membership');
  await expect(403, 'GET', '/api/admin/membership', { token: nobody });
  await expect(403, 'GET', '/api/admin/membership', { token: usersAdmin });
  const view = await expect(200, 'GET', '/api/admin/membership', { token: settingsAdmin });
  assert.equal(view.settings.plans.vip.yearlyCents, 14900);
  assert.equal(view.settings.discounts.length, 10);
  assert.deepEqual(view.settings.discounts.find((row) => row.product === 'consultation'), { product: 'consultation', advanced: 40, vip: 50 });
  assert.equal(view.products.length, 10);
  const forecast = view.products.find((product) => product.key === 'deep_insights_forecast');
  assert.equal(forecast.baseCents, 2900);
  assert.match(forecast.label, /forecast/i);
  assert.equal(view.products.find((product) => product.key === 'consultation').baseCents, 4900);

  // Saved, audited and used.
  const next = structuredClone(view.settings);
  next.plans.advanced.yearlyCents = 9900;
  next.discounts.find((row) => row.product === 'consultation').vip = 100;
  next.trialDays = 14;
  await expect(403, 'PUT', '/api/admin/membership', { token: usersAdmin, body: next });
  await expect(200, 'PUT', '/api/admin/membership', { token: settingsAdmin, body: next });
  const again = await expect(200, 'GET', '/api/admin/membership', { token: root });
  assert.equal(again.settings.plans.advanced.yearlyCents, 9900);
  assert.equal(again.settings.trialDays, 14);
  assert.equal(again.settings.discounts.find((row) => row.product === 'consultation').vip, 100);
  assert.equal((await database.one("SELECT COUNT(*)::int AS c FROM audit_logs WHERE action='membership.settings'")).c, 1);
  assert.equal((await expect(200, 'GET', '/api/membership', { token: (await expect(201, 'POST', '/api/auth/register', {
    body: { name: 'Pat', email: 'pat@example.test', password: 'quiet-harbour-42' },
  })).token })).plans.advanced.yearlyCents, 9900);

  // Refused: unknown product, out of range, a product twice, a missing field.
  const bad = (change) => {
    const copy = structuredClone(next);
    change(copy);
    return copy;
  };
  const refusals = [
    bad((c) => c.discounts.push({ product: 'deep_insights_nothing', advanced: 1, vip: 1 })),
    bad((c) => { c.discounts[0].vip = 101; }),
    bad((c) => { c.discounts[0].advanced = -1; }),
    bad((c) => { c.discounts[0].advanced = 1.5; }),
    bad((c) => c.discounts.push({ ...c.discounts[0] })),
    bad((c) => { c.plans.vip.yearlyCents = 10_000_01; }),
    bad((c) => { c.trialDays = 0; }),
    bad((c) => { c.trialLevel = 'normal'; }),
    bad((c) => { delete c.plans; }),
  ];
  for (const body of refusals) await expect(400, 'PUT', '/api/admin/membership', { token: root, body });
  assert.equal((await expect(200, 'GET', '/api/admin/membership', { token: root })).settings.plans.advanced.yearlyCents, 9900);

  // Gifts.
  const target = (await expect(201, 'POST', '/api/auth/register', {
    body: { name: 'Gift', email: 'gift@example.test', password: 'quiet-harbour-42' },
  })).user;
  const gift = (token, body, id = target.id) => api.call('POST', `/api/admin/users/${id}/membership`, { token, body });
  assert.equal((await gift(settingsAdmin, { level: 'vip', days: 30 })).status, 403);
  assert.equal((await gift(usersAdmin, { level: 'normal', days: 30 })).status, 400);
  assert.equal((await gift(usersAdmin, { level: 'vip', days: 0 })).status, 400);
  assert.equal((await gift(usersAdmin, { level: 'vip', days: 3651 })).status, 400);
  assert.equal((await gift(usersAdmin, { level: 'vip', days: 30 }, 'missing')).status, 404);
  assert.equal((await gift(usersAdmin, { level: 'vip', days: 30 })).status, 200);
  const row = await database.one('SELECT level,source FROM memberships WHERE user_id=$1', [target.id]);
  assert.deepEqual(row, { level: 'vip', source: 'admin' });
  assert.equal((await database.one("SELECT COUNT(*)::int AS c FROM audit_logs WHERE action='membership.grant'")).c, 1);
  const listed = (await expect(200, 'GET', '/api/admin/users?q=gift%40example', { token: usersAdmin })).items[0];
  assert.equal(listed.membershipLevel, 'vip');
  assert.ok(Date.parse(listed.membershipEndsAt) > Date.now() + 29 * 24 * 60 * 60 * 1000);
  const plain = (await expect(200, 'GET', '/api/admin/users?q=pat%40example', { token: usersAdmin })).items[0];
  assert.equal(plain.membershipLevel, 'normal');
  assert.equal(plain.membershipEndsAt, null);
});

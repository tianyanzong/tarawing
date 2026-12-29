'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
// A detailed report is free while an account is new, previewed for visitors, then bought.
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const PASSWORD = 'quiet-harbour-42';
const DAY = 24 * 60 * 60 * 1000;

dbTest('detailed reports: visitor preview, free days, price, discount and unlocked reports stay', { timeout: 600000 }, async (t) => {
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
  const register = async (email) => {
    const r = await expect(201, 'POST', '/api/auth/register', { body: { name: 'Det', email, password: PASSWORD } });
    return { token: r.token, id: r.user.id };
  };
  const reading = async (token) => (await expect(201, 'POST', '/api/readings', { token, body: { type: 'holy_triangle' } })).id;

  // A visitor reads the first section only; the rest is not in the response.
  const visitorReading = await reading();
  const preview = await expect(200, 'POST', `/api/readings/${visitorReading}/detail-preview`);
  assert.ok(preview.preview.length > 0);
  assert.equal(preview.previewDoc.sections.length, 1);
  assert.ok(preview.hiddenSections >= 1);
  const full = await database.one('SELECT id FROM readings WHERE id=$1', [visitorReading]);
  assert.ok(full);
  await expect(401, 'POST', `/api/readings/${visitorReading}/detail`);
  // The page tells a visitor how long a new account reads for free.
  const freeDaysShown = async () => (await expect(200, 'GET', `/api/readings/${visitorReading}`)).pricing.detailFreeDays;
  assert.equal(await freeDaysShown(), 7);

  // A new account opens it free; the view says until when.
  const fresh = await register('fresh@example.test');
  const freshReading = await reading(fresh.token);
  const view = await expect(200, 'GET', `/api/readings/${freshReading}`, { token: fresh.token });
  assert.equal(view.pricing.detailFree, true);
  assert.ok(view.pricing.detailFreeUntil > new Date().toISOString());
  await expect(400, 'POST', '/api/orders', { token: fresh.token, body: { readingId: freshReading, tier: 'detail' } });
  const opened = await expect(200, 'POST', `/api/readings/${freshReading}/detail`, { token: fresh.token });
  assert.equal(opened.detailedUnlocked, true);

  // After the free days: a reading opened before stays open; a new one is bought.
  const old = await register('old@example.test');
  const earlier = await reading(old.token);
  await expect(200, 'POST', `/api/readings/${earlier}/detail`, { token: old.token });
  const later = await reading(old.token);
  await database.run('UPDATE users SET created_at=$1 WHERE id=$2', [new Date(Date.now() - 8 * DAY).toISOString(), old.id]);
  assert.equal((await expect(200, 'GET', `/api/readings/${earlier}`, { token: old.token })).detailedUnlocked, true);
  const blocked = await api.call('POST', `/api/readings/${later}/detail`, { token: old.token });
  assert.equal(blocked.status, 402);
  assert.equal(blocked.body.details.code, 'PAYMENT_REQUIRED');
  const lateView = await expect(200, 'GET', `/api/readings/${later}`, { token: old.token });
  assert.equal(lateView.pricing.detailFree, false);
  assert.ok(lateView.pricing.detailCents > 0);
  assert.equal(lateView.detailedReport, null);

  // Day 6 is still free, day 7 is not.
  await database.run('UPDATE users SET created_at=$1 WHERE id=$2', [new Date(Date.now() - 6 * DAY).toISOString(), old.id]);
  assert.equal((await expect(200, 'GET', `/api/readings/${later}`, { token: old.token })).pricing.detailFree, true);
  await database.run('UPDATE users SET created_at=$1 WHERE id=$2', [new Date(Date.now() - 8 * DAY).toISOString(), old.id]);

  // Buying: the server's price, paid by hand, then the report opens.
  const order = await expect(201, 'POST', '/api/orders', { token: old.token, body: { readingId: later, tier: 'detail' } });
  assert.equal(order.amountCents, lateView.pricing.detailCents);
  assert.equal(order.tier, 'detail');
  assert.equal(order.category, 'spreads');
  const submitted = await expect(200, 'POST', `/api/orders/${order.id}/submit-payment`, {
    token: old.token, body: { paymentMethodId: 'qr1', paymentReference: 'D-1' },
  });
  assert.equal(submitted.status, 'detail_tobepaid');
  assert.equal((await api.call('POST', `/api/readings/${later}/detail`, { token: old.token })).status, 402, 'not before it is verified');
  await expect(200, 'POST', `/api/admin/orders/${order.id}/verify-payment`, { token: root });
  const unlocked = await expect(200, 'GET', `/api/readings/${later}`, { token: old.token });
  assert.equal(unlocked.detailedUnlocked, true);
  assert.equal(unlocked.detailedPaid, true);
  assert.ok(unlocked.detailedReport.length > 0);
  await expect(400, 'POST', '/api/orders', { token: old.token, body: { readingId: later, tier: 'detail' } });

  // A VIP's discount is 100%: free at any age.
  const vip = await register('vip@example.test');
  await database.run('UPDATE users SET created_at=$1 WHERE id=$2', [new Date(Date.now() - 90 * DAY).toISOString(), vip.id]);
  await database.run(
    `INSERT INTO memberships (id,user_id,level,source,starts_at,ends_at,created_at) VALUES ('mem_vipd',$1,'vip','admin',$2,$3,$2)`,
    [vip.id, new Date().toISOString(), new Date(Date.now() + 30 * DAY).toISOString()],
  );
  const vipReading = await reading(vip.token);
  assert.equal((await expect(200, 'POST', `/api/readings/${vipReading}/detail`, { token: vip.token })).detailedUnlocked, true);

  // The admin sets the free days; 0 means charging at once.
  const settings = (await expect(200, 'GET', '/api/admin/membership', { token: root })).settings;
  assert.equal(settings.detailFreeDays, 7);
  await expect(200, 'PUT', '/api/admin/membership', { token: root, body: { ...settings, detailFreeDays: 0 } });
  assert.equal(await freeDaysShown(), 0);
  const newest = await register('newest@example.test');
  const newestReading = await reading(newest.token);
  assert.equal((await api.call('POST', `/api/readings/${newestReading}/detail`, { token: newest.token })).status, 402);
  await expect(400, 'PUT', '/api/admin/membership', { token: root, body: { ...settings, detailFreeDays: -1 } });
});

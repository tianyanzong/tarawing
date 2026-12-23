'use strict';
// A paid question answered by a person, through the same orders and publishing.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');

const connectionString = process.env.TEST_DATABASE_URL;
const personalTest = connectionString ? test : test.skip;

personalTest('a personal reading is paid for, then answered by a person', { timeout: 300000 }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  const { call, database } = api;
  const create = (body) => call('POST', '/api/readings', { body: { type: 'personal_reading', ...body } });

  assert.equal((await create({})).status, 400, 'a question is required');
  assert.equal((await create({ question: '   ' })).status, 400);
  assert.equal((await create({ question: 'I want to end my life' })).status, 422);
  const created = await create({ question: 'Should I take the job abroad?', birthDate: '1990-06-15' });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const { id } = created.body.data;
  assert.deepEqual(created.body.data.resultBasic, { kind: 'personal' });

  const simple = await call('POST', `/api/readings/${id}/simple-report`);
  assert.match(simple.body.data.simpleReport, /a person/i);

  const user = (await call('POST', '/api/auth/register', {
    body: { name: 'Po', email: 'po@example.test', password: 'po-password' },
  })).body.data;
  const root = (await call('POST', '/api/admin/login', { body: SUPER_ADMIN })).body.data.token;
  assert.equal((await call('POST', `/api/readings/${id}/detail`, { token: user.token })).status, 400);
  await call('PUT', '/api/admin/settings', {
    token: root,
    body: { currentPassword: SUPER_ADMIN.password, paymentMethods: [{ id: 'qr', name: 'QR', enabled: true, qrImage: 'data:image/png;base64,AAAA', order: 0 }] },
  });

  const order = await call('POST', '/api/orders', { token: user.token, body: { readingId: id, tier: 'deep_insights' } });
  assert.equal(order.status, 201, JSON.stringify(order.body));
  assert.equal(order.body.data.amountCents, 4900);
  await call('POST', `/api/orders/${order.body.data.id}/submit-payment`, { token: user.token, body: { paymentMethodId: 'qr' } });
  const verified = await call('POST', `/api/admin/orders/${order.body.data.id}/verify-payment`, { token: root });
  assert.equal(verified.status, 200, JSON.stringify(verified.body));

  const queue = (await call('GET', '/api/admin/deep-insights-queue', { token: root })).body.data;
  assert.ok(queue.some((row) => row.readingId === id));
  const generated = await call('POST', `/api/admin/readings/${id}/deep-insights/generate-ai`, { token: root });
  assert.equal(generated.status, 400);
  assert.match(generated.body.error, /person/i);
  const stored = await database.one('SELECT deep_insights_draft, ai_prompt FROM readings WHERE id=$1', [id]);
  assert.equal(stored.deep_insights_draft, null);

  const answer = 'Take the offer to a second conversation before deciding.';
  assert.equal((await call('POST', `/api/admin/readings/${id}/deep-insights/save-manual`, { token: root, body: { text: answer } })).status, 200);
  const view = (await call('GET', `/api/readings/${id}`, { token: user.token })).body.data;
  assert.equal(view.category, 'personal');
  assert.equal(view.deepInsights.report, answer);
  const pdf = await call('GET', `/api/readings/${id}/export-pdf?tier=deep_insights`, { token: user.token });
  assert.equal(pdf.body.magic, '%PDF');

  const shared = await call('POST', `/api/readings/${id}/share`, { token: user.token });
  assert.equal(shared.status, 400, 'a private question is never shared');
});

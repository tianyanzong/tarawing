'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
// One follow-up question on a published Deep Insights report.
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');
const { eventually } = require('./support/fakeSmtp');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const PASSWORD = 'quiet-harbour-42';

dbTest('a paid report takes one follow-up question, answered by publishing', { timeout: 600000 }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  async function expect(status, method, route, options) {
    const response = await api.call(method, route, options);
    assert.equal(response.status, status, `${method} ${route}: ${JSON.stringify(response.body)}`);
    return response.body.data === undefined ? response.body : response.body.data;
  }
  const register = async (email) => (await expect(201, 'POST', '/api/auth/register', {
    body: { name: 'Priya', email, password: PASSWORD },
  })).token;
  const token = await register('follow@example.test');
  const stranger = await register('stranger@example.test');
  const root = (await expect(200, 'POST', '/api/admin/login', { body: SUPER_ADMIN })).token;

  const reading = await expect(201, 'POST', '/api/readings', { token, body: { type: 'holy_triangle' } });
  await expect(200, 'POST', `/api/readings/${reading.id}/simple-report`, { token });
  await api.database.run(
    `INSERT INTO orders (id,user_id,reading_id,product_code,amount_cents,status,created_at,updated_at)
     SELECT 'ord_follow',user_id,id,'deep_insights_spreads',100,'paid',created_at,created_at FROM readings WHERE id=$1`,
    [reading.id],
  );
  const ask = `/api/readings/${reading.id}/follow-up`;
  const admin = `/api/admin/readings/${reading.id}`;
  const view = async () => (await expect(200, 'GET', `/api/readings/${reading.id}`, { token })).deepInsights;

  await expect(409, 'POST', ask, { token, body: { question: 'Too early?' } });
  await expect(200, 'POST', `${admin}/deep-insights/save-manual`, { token: root, body: { text: 'The report.' } });
  assert.equal((await view()).canAskFollowUp, true);
  assert.equal((await view()).followUp, null);
  await expect(409, 'POST', `${admin}/follow-up/save-manual`, { token: root, body: { text: 'Nothing was asked.' } });

  await expect(400, 'POST', ask, { token, body: { question: '   ' } });
  await expect(400, 'POST', ask, { token, body: { question: 'a'.repeat(501) } });
  await expect(404, 'POST', ask, { token: stranger, body: { question: 'Mine?' } });
  const refused = await api.call('POST', ask, { token, body: { question: 'I want to kill myself' } });
  assert.ok(refused.status >= 400, 'a crisis question is refused');
  assert.equal((await view()).followUp, null, 'and does not use up the question');

  await expect(200, 'POST', ask, { token, body: { question: '  Which card first?  ' } });
  await expect(409, 'POST', ask, { token, body: { question: 'And another?' } });
  assert.equal((await view()).followUp.question, 'Which card first?');
  assert.equal((await view()).canAskFollowUp, false);

  // Still owed: neither the reading nor the account can go.
  await expect(409, 'DELETE', `/api/readings/${reading.id}`, { token });
  await expect(409, 'POST', '/api/auth/delete-account', { token, body: { currentPassword: PASSWORD } });
  const waiting = await expect(200, 'GET', '/api/admin/deep-insights-queue', { token: root });
  assert.deepEqual(waiting.map((row) => [row.readingId, row.followUp, row.hasDraft]), [[reading.id, true, false]]);

  const asked = await expect(202, 'POST', `${admin}/follow-up/generate-ai`, { token: root });
  const ended = await eventually(async () => {
    const status = await expect(200, 'GET', `${admin}/generation/${asked.id}`, { token: root });
    return status.status === 'failed' && status;
  }, 'the draft failed');
  assert.match(ended.error, /No enabled AI providers/);
  await expect(200, 'POST', `${admin}/follow-up/save-draft`, { token: root, body: { text: 'Unfinished thought' } });
  assert.equal((await view()).followUp.answer, null);
  assert.equal((await expect(200, 'GET', admin, { token: root })).followupDraft, 'Unfinished thought');
  const before = JSON.stringify(await expect(200, 'GET', '/api/auth/export', { token }));
  assert.match(before, /Which card first\?/);
  assert.doesNotMatch(before, /Unfinished thought/);
  assert.doesNotMatch(JSON.stringify(await view()), /Unfinished thought/);

  await expect(200, 'POST', `${admin}/follow-up/save-manual`, { token: root, body: { text: 'Start with the first card.' } });
  assert.equal((await view()).followUp.answer, 'Start with the first card.');
  assert.deepEqual(await expect(200, 'GET', '/api/admin/deep-insights-queue', { token: root }), []);
  const notices = await expect(200, 'GET', '/api/notifications', { token });
  assert.match(JSON.stringify(notices), /follow-up question is ready/);
  const { shareKey } = await expect(200, 'POST', `/api/readings/${reading.id}/share`, { token });
  assert.doesNotMatch(JSON.stringify(await expect(200, 'GET', `/api/share/${shareKey}`)), /Which card|first card/);
  await expect(200, 'DELETE', `/api/readings/${reading.id}`, { token });
});

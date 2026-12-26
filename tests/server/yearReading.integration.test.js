'use strict';
// The year-ahead reading goes through the same tiers and payment as the others.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { startApiServer } = require('./support/apiServer');
const { buildDeepInsightsPrompt } = serverRequire('./services/deepInsightsPrompt');

const connectionString = process.env.TEST_DATABASE_URL;
const yearTest = connectionString ? test : test.skip;

const BODY = {
  type: 'astrology_yearly', birthDate: '1990-06-15', birthTime: '08:30',
  latitude: -33.87, longitude: 151.21, transitDate: '2027-01-01', question: 'What does my work year hold?',
};

yearTest('a year-ahead reading: free overview, a timeline free for a new account, paid Deep Insights', { timeout: 300000 }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  const { call, database } = api;

  const created = await call('POST', '/api/readings', { body: BODY });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const { id, resultBasic } = created.body.data;
  assert.equal(resultBasic.kind, 'yearly');
  assert.ok(resultBasic.events.length > 10);

  const simple = await call('POST', `/api/readings/${id}/simple-report`);
  assert.match(simple.body.data.simpleReport, /THE YEAR AT A GLANCE/);

  const user = (await call('POST', '/api/auth/register', {
    body: { name: 'Yu', email: 'yu@example.test', password: 'yu-password' },
  })).body.data;
  const detail = await call('POST', `/api/readings/${id}/detail`, { token: user.token });
  assert.equal(detail.status, 200, JSON.stringify(detail.body));
  assert.match(detail.body.data.detailedReport, /YOUR TWELVE MONTHS/);
  for (const month of ['January 2027', 'December 2027']) assert.match(detail.body.data.detailedReport, new RegExp(month));
  assert.equal(detail.body.data.category, 'forecast');
  assert.equal(detail.body.data.pricing.deepInsightsCents, 3900);

  const order = await call('POST', '/api/orders', { token: user.token, body: { readingId: id, tier: 'deep_insights' } });
  assert.equal(order.status, 201, JSON.stringify(order.body));
  assert.equal(order.body.data.amountCents, 3900);

  const stored = await database.one('SELECT * FROM readings WHERE id=$1', [id]);
  const prompt = buildDeepInsightsPrompt(stored);
  assert.equal(prompt.long, true, 'a long report needs more room and time');
  assert.match(prompt.system, /month by month/i);
  assert.doesNotMatch(prompt.system, /seven-day plan/);
  assert.match(prompt.user, /1300-1700 words/);
  assert.match(prompt.user, /January 2027/);

  const { body: share } = await call('POST', `/api/readings/${id}/share`, { token: user.token });
  const shared = JSON.stringify((await call('GET', `/api/share/${share.data.shareKey}`)).body);
  assert.doesNotMatch(shared, /utcDate|1990-06-/);
});

yearTest('the year-ahead report has its own price', { timeout: 300000 }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  const pricing = (await api.call('GET', '/api/pricing')).body.data;
  assert.deepEqual(pricing.relationship, { detail: 1900, deepInsights: 3900 });
  assert.deepEqual(pricing.forecast, { detail: 1900, deepInsights: 3900 });
});

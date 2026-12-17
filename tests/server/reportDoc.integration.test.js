'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
// Reports are stored as sections, with their plain text alongside.
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const headings = (doc) => doc.sections.map((section) => section.heading).filter(Boolean);

dbTest('reports are saved as documents', { timeout: 600000 }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  async function expect(status, method, route, options) {
    const response = await api.call(method, route, options);
    assert.equal(response.status, status, `${method} ${route}: ${JSON.stringify(response.body)}`);
    return response.body.data === undefined ? response.body : response.body.data;
  }
  const token = (await expect(201, 'POST', '/api/auth/register', {
    body: { name: 'Priya', email: 'docs@example.test', password: 'quiet-harbour-42' },
  })).token;
  const reading = await expect(201, 'POST', '/api/readings', { token, body: { type: 'holy_triangle' } });

  const simple = await expect(200, 'POST', `/api/readings/${reading.id}/simple-report`, { token });
  assert.ok(headings(simple.simpleReportDoc).includes('CARD BY CARD'));
  assert.doesNotMatch(simple.simpleReport, /==/);
  const view = await expect(200, 'POST', `/api/readings/${reading.id}/detail`, { token });
  assert.equal(headings(view.detailedReportDoc)[0], 'IN SHORT');
  assert.deepEqual(view.simpleReportDoc, simple.simpleReportDoc);

  await api.database.run(
    `INSERT INTO orders (id,user_id,reading_id,product_code,amount_cents,status,created_at,updated_at)
     SELECT 'ord_doc',user_id,id,'deep_insights_spreads',100,'paid',created_at,created_at FROM readings WHERE id=$1`,
    [reading.id],
  );
  const root = (await expect(200, 'POST', '/api/admin/login', { body: SUPER_ADMIN })).token;
  const admin = `/api/admin/readings/${reading.id}`;
  await expect(200, 'POST', `${admin}/deep-insights/save-draft`, { token: root, body: { text: '== 要点 ==\n1. 先写下来' } });
  const drafted = await expect(200, 'GET', admin, { token: root });
  assert.equal(drafted.deepInsightsDraft, '要点\n1. 先写下来');
  assert.deepEqual(headings(drafted.deepInsightsDraftDoc), ['要点']);

  await expect(200, 'POST', `${admin}/deep-insights/save-manual`, { token: root, body: { text: '== 回答 ==\n一段话。' } });
  const published = await expect(200, 'GET', `/api/readings/${reading.id}`, { token });
  assert.deepEqual(headings(published.deepInsights.reportDoc), ['回答']);
  assert.equal((await expect(200, 'GET', admin, { token: root })).deepInsightsDraftDoc, null);
});

'use strict';
// The longer relationship report: synastry, plus the year ahead for both people.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { startApiServer } = require('./support/apiServer');
const { buildDeepInsightsPrompt } = serverRequire('./services/deepInsightsPrompt');

const connectionString = process.env.TEST_DATABASE_URL;
const pairTest = connectionString ? test : test.skip;

const BODY = {
  type: 'astrology_relationship', name: 'Ada', birthDate: '1990-06-15', birthTime: '08:30',
  latitude: -33.87, longitude: 151.21, transitDate: '2027-01-01',
  partner: { name: 'Ben', birthDate: '1988-11-02' },
};

pairTest('a relationship report: both charts and their year, sold at its own price', { timeout: 300000 }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  const { call, database } = api;

  const alone = await call('POST', '/api/readings', { body: { ...BODY, partner: undefined } });
  assert.equal(alone.status, 400);
  const created = await call('POST', '/api/readings', { body: BODY });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const { id, resultBasic } = created.body.data;
  assert.equal(resultBasic.kind, 'synastry');
  assert.equal(resultBasic.timing.from, '2027-01-01');
  assert.ok(resultBasic.timing.first.length && resultBasic.timing.second.length);
  assert.ok(resultBasic.timing.first.every((e) => ['Sun', 'Moon', 'Venus', 'Mars', 'Ascendant'].includes(e.point)));
  // No birth time for the second person, so their Moon is not dated.
  assert.ok(resultBasic.timing.second.every((e) => e.point !== 'Moon'));

  const simple = await call('POST', `/api/readings/${id}/simple-report`);
  assert.equal(simple.status, 200, JSON.stringify(simple.body));

  const user = (await call('POST', '/api/auth/register', {
    body: { name: 'Ada', email: 'ada@example.test', password: 'ada-password' },
  })).body.data;
  const detail = await call('POST', `/api/readings/${id}/detail`, { token: user.token });
  assert.equal(detail.status, 200, JSON.stringify(detail.body));
  for (const heading of ['SYNASTRY GUIDANCE', 'COMPOSITE CHART', 'THE NEXT TWELVE MONTHS', "Ada's year", "Ben's year"]) {
    assert.ok(detail.body.data.detailedReport.includes(heading), heading);
  }
  assert.equal(detail.body.data.category, 'relationship');
  assert.equal(detail.body.data.pricing.deepInsightsCents, 3900);

  const prompt = buildDeepInsightsPrompt(await database.one('SELECT * FROM readings WHERE id=$1', [id]));
  assert.equal(prompt.long, true, 'a long report needs more room and time');
  assert.match(prompt.system, /two people/i);
  assert.match(prompt.user, /1300-1700 words/);
  assert.match(prompt.user, /Ben's year/);

  const { body: share } = await call('POST', `/api/readings/${id}/share`, { token: user.token });
  const shared = JSON.stringify((await call('GET', `/api/share/${share.data.shareKey}`)).body);
  assert.doesNotMatch(shared, /utcDate|timing|1990-06-|1988-11-/);
});

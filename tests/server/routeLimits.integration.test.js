'use strict';
// Every route that computes or writes has a limit, tighter where a request costs more.
const assert = require('node:assert/strict');
const test = require('node:test');
const { startApiServer } = require('./support/apiServer');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const from = (ip) => ({ 'X-Forwarded-For': ip });
const YEAR = { type: 'astrology_yearly', birthDate: '1990-05-12' };

dbTest('limits on routes that cost something', { timeout: 300000 }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  const { call } = api;
  const register = async (name) => (await call('POST', '/api/auth/register', {
    body: { name, email: `${name}@example.test`, password: 'long-enough-password' }, headers: from('192.0.2.200'),
  })).body.data.token;
  const user = await register('one');
  const other = await register('two');
  const spend = async (times, request) => {
    const statuses = [];
    for (let i = 0; i < times; i += 1) statuses.push((await request(i)).status);
    return statuses;
  };

  await t.test('the heavy charts: 10 in ten minutes, and one IPv6 network counts as one address', async () => {
    const statuses = await spend(11, (i) => call('POST', '/api/readings', { body: YEAR, headers: from(`2001:db8:1:2::${i + 1}`) }));
    assert.deepEqual(statuses, [...Array(10).fill(201), 429]);
    const light = await call('POST', '/api/readings', { body: { type: 'tarot' }, headers: from('2001:db8:1:2::99') });
    assert.equal(light.status, 201, 'a card can still be drawn');
  });

  await t.test('an account is counted wherever it signs in from; another account is not affected', async () => {
    const draw = (token) => (i) => call('POST', '/api/readings', { token, body: YEAR, headers: from(`198.51.100.${i + 1}`) });
    assert.equal((await spend(11, draw(user))).at(-1), 429);
    assert.equal((await draw(other)(50)).status, 201);
  });

  await t.test('one visitor who has used up the share pictures does not use up those of others', async () => {
    const picture = (ip) => call('GET', '/api/share/missing/picture', { headers: from(ip) });
    assert.equal((await spend(121, () => picture('192.0.2.1'))).at(-1), 429);
    assert.equal((await picture('192.0.2.2')).status, 404);
  });

  // Unknown ids answer 404 at almost no cost, which is enough to count requests.
  const routes = [
    ['reports', 60, 404, (token) => call('POST', '/api/readings/rd_missing/simple-report', { token, headers: from('203.0.113.1') })],
    ['reports', 60, 404, (token) => call('POST', '/api/readings/rd_missing/detail-preview', { token, headers: from('203.0.113.2') })],
    ['reports', 60, 404, () => call('POST', '/api/readings/rd_missing/detail', { token: user, headers: from('203.0.113.3') })],
    ['share links', 120, 404, () => call('GET', '/api/share/missing', { headers: from('203.0.113.4') })],
    ['orders', 30, 404, () => call('POST', '/api/orders', { token: user, body: { readingId: 'rd_missing', tier: 'deep_insights' }, headers: from('203.0.113.5') })],
    ['share pictures', 120, 404, () => call('GET', '/api/share/missing/picture', { headers: from('203.0.113.6') })],
    ['email links', 30, 400, () => call('POST', '/api/auth/verify-email', { body: { token: 'x'.repeat(40) }, headers: from('203.0.113.7') })],
    ['small changes', 120, 404, () => call('DELETE', '/api/readings/rd_missing', { token: user, headers: from('203.0.113.8') })],
  ];
  for (const [name, max, usual, request] of routes) {
    await t.test(`${name}: ${max} in ten minutes, then 429`, async () => {
      const statuses = await spend(max + 1, () => request());
      assert.equal(statuses[0], usual);
      assert.equal(statuses.at(-2), usual);
      assert.equal(statuses.at(-1), 429);
    });
  }
});

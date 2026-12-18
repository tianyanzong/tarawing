'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { startApiServer } = require('./support/apiServer');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;

dbTest('anyone can look a birthplace up, and nothing is kept', { timeout: 600000 }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  const search = (q) => api.call('GET', `/api/places?q=${encodeURIComponent(q)}`);

  const found = await search('Chengdu');
  assert.equal(found.status, 200);
  assert.deepEqual(
    [found.body.data[0].label, found.body.data[0].latitude, found.body.data[0].timeZone],
    ['Chengdu, Sichuan, China', 30.667, 'Asia/Shanghai'],
  );
  assert.equal((await search('悉尼')).body.data[0].countryCode, 'AU');
  assert.deepEqual((await search('qqqqzzzz')).body.data, []);
  assert.equal((await search('')).status, 400);
  assert.equal((await search('x'.repeat(61))).status, 400);
  assert.equal((await api.call('GET', '/api/places')).status, 400);
});

'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const test = require('node:test');
const assert = require('node:assert/strict');
const { checkHealth } = serverRequire('./services/healthService');

test('health is ok when the database answers', async () => {
  const database = { one: async () => ({ ok: 1 }) };
  assert.deepEqual(await checkHealth(database), { status: 'ok' });
});

test('health reports 503 without leaking the database error', async () => {
  const database = { one: async () => { throw new Error('password authentication failed for user "x"'); } };
  await assert.rejects(checkHealth(database), (error) => {
    assert.equal(error.status, 503);
    assert.equal(error.message, 'Database unavailable.');
    return true;
  });
});

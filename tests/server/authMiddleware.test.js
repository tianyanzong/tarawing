'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
// What a signed-in request gets when the token is bad and when the database
// fails. The database is stubbed, so this runs without PostgreSQL.
const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = serverRequire('jsonwebtoken');

// The rate limiter's cleanup timer would otherwise keep this process alive.
const realSetInterval = global.setInterval;
global.setInterval = (...args) => realSetInterval(...args).unref();
const { signAdminToken, signUserToken } = serverRequire('./middlewares/auth');
const { createApp } = serverRequire('./app');
const { db } = serverRequire('./db');
global.setInterval = realSetInterval;

const USER = { id: 'usr_stub', email: 'stub@example.test', role: 'normal' };
const EXPIRED = 'Your session has expired. Please sign in again.';
const broken = async () => { throw new Error('connection terminated'); };

/** Calls the real app; `user` and `write` replace the two database calls. */
async function request(t, route, { token, user = async () => USER, write = async () => ({}) }) {
  t.mock.method(db, 'one', user);
  t.mock.method(db, 'run', write);
  t.mock.method(db, 'all', async () => []);
  t.mock.method(console, 'error', () => {});
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const response = await fetch(`http://127.0.0.1:${server.address().port}${route}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(3000),
  });
  return { status: response.status, body: await response.json() };
}

// /api/auth/me only needs a user; /api/notifications needs an active one.
const GUARDED = ['/api/auth/me', '/api/notifications'];

for (const route of GUARDED) {
  test(`${route}: a bad token is an expired session`, async (t) => {
    const forged = jwt.sign({ kind: 'user', id: USER.id }, 'another-secret');
    const wrongKind = signAdminToken({ id: USER.id, username: 'admin', role: 'admin' });
    for (const token of ['not-a-token', forged, wrongKind]) {
      const response = await request(t, route, { token });
      assert.deepEqual(response, { status: 401, body: { error: EXPIRED } });
      t.mock.restoreAll();
    }
  });

  test(`${route}: a token for a deleted account is refused`, async (t) => {
    const response = await request(t, route, { token: signUserToken(USER), user: async () => null });
    assert.deepEqual(response, { status: 401, body: { error: 'Account not found.' } });
  });

  test(`${route}: a failed user lookup is a server error, not an expired session`, async (t) => {
    const response = await request(t, route, { token: signUserToken(USER), user: broken });
    assert.deepEqual(response, { status: 500, body: { error: 'Internal server error.' } });
  });
}

test('a failed last-activity update answers with a server error', async (t) => {
  const response = await request(t, '/api/notifications', { token: signUserToken(USER), write: broken });
  assert.deepEqual(response, { status: 500, body: { error: 'Internal server error.' } });
});

test('a suspended account is refused without recording activity', async (t) => {
  let writes = 0;
  const response = await request(t, '/api/notifications', {
    token: signUserToken(USER),
    user: async () => ({ ...USER, role: 'banned_temp' }),
    write: async () => { writes += 1; },
  });
  assert.equal(response.status, 403);
  assert.equal(writes, 0);
});

test('an active account gets through and its activity is recorded', async (t) => {
  const writes = [];
  const response = await request(t, '/api/notifications', {
    token: signUserToken(USER),
    write: async (sql, params) => { writes.push([sql, params[1]]); },
  });
  assert.equal(response.status, 200);
  assert.deepEqual(writes, [['UPDATE users SET last_active=$1 WHERE id=$2', USER.id]]);
});

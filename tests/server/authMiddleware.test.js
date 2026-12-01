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
async function request(t, route, {
  token, user = async () => USER, write = async () => ({}), method = 'GET', body,
}) {
  t.mock.method(db, 'one', user);
  t.mock.method(db, 'run', write);
  t.mock.method(db, 'all', async () => []);
  t.mock.method(console, 'error', () => {});
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const response = await fetch(`http://127.0.0.1:${server.address().port}${route}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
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

const ADMIN = { id: 'adm_stub', username: 'stub', role: 'admin', status: 'enabled', permissions: '[]' };
const ADMIN_REQUIRED = { status: 401, body: { error: 'Admin authentication required.' } };
// One route per admin guard: any admin, one permission, super admin.
const ADMIN_GUARDED = ['/api/admin/me', '/api/admin/audit-logs', '/api/admin/admins'];

for (const route of ADMIN_GUARDED) {
  test(`${route}: a bad token or an unusable admin account is refused`, async (t) => {
    const forged = jwt.sign({ kind: 'admin', id: ADMIN.id }, 'another-secret');
    for (const token of [undefined, 'not-a-token', forged, signUserToken(USER)]) {
      assert.deepEqual(await request(t, route, { token }), ADMIN_REQUIRED);
      t.mock.restoreAll();
    }
    for (const row of [null, { ...ADMIN, status: 'disabled' }]) {
      const response = await request(t, route, { token: signAdminToken(ADMIN), user: async () => row });
      assert.deepEqual(response, ADMIN_REQUIRED);
      t.mock.restoreAll();
    }
  });

  test(`${route}: a failed admin lookup is a server error, not a sign-out`, async (t) => {
    const response = await request(t, route, { token: signAdminToken(ADMIN), user: broken });
    assert.deepEqual(response, { status: 500, body: { error: 'Internal server error.' } });
  });
}

test('admin guards allow by permission and super admin role', async (t) => {
  const cases = [
    ['/api/admin/me', ADMIN, 200],
    ['/api/admin/audit-logs', ADMIN, 403],
    ['/api/admin/audit-logs', { ...ADMIN, permissions: '["settings"]' }, 200],
    ['/api/admin/audit-logs', { ...ADMIN, role: 'super' }, 200],
    ['/api/admin/admins', { ...ADMIN, permissions: '["settings"]' }, 403],
    ['/api/admin/admins', { ...ADMIN, role: 'super' }, 200],
  ];
  for (const [route, row, status] of cases) {
    const response = await request(t, route, { token: signAdminToken(ADMIN), user: async () => row });
    assert.equal(response.status, status, `${route} as ${row.role} ${row.permissions}`);
    t.mock.restoreAll();
  }
});

// Reading a result is open to visitors; no stored reading makes it a 404.
const OPTIONAL = '/api/readings/rd_stub';
const failUserLookup = async (sql) => {
  if (sql.includes('FROM users')) throw new Error('connection terminated');
  return null;
};

test('optional sign-in lets visitors through, with or without a usable token', async (t) => {
  for (const token of [undefined, 'not-a-token', signAdminToken(ADMIN)]) {
    const response = await request(t, OPTIONAL, { token, user: failUserLookup });
    assert.equal(response.status, 404);
    t.mock.restoreAll();
  }
});

test('optional sign-in does not turn a signed-in visitor anonymous when the lookup fails', async (t) => {
  const response = await request(t, OPTIONAL, { token: signUserToken(USER), user: failUserLookup });
  assert.deepEqual(response, { status: 500, body: { error: 'Internal server error.' } });
});

const CHANGED = { ...USER, password: 'hash', token_version: 1 };

for (const route of GUARDED) {
  test(`${route}: a token issued before a password change is an expired session`, async (t) => {
    const response = await request(t, route, { token: signUserToken(USER), user: async () => CHANGED });
    assert.deepEqual(response, { status: 401, body: { error: EXPIRED } });
  });
}

test('a token issued after a password change signs in, without exposing the version', async (t) => {
  const response = await request(t, '/api/auth/me', {
    token: signUserToken(CHANGED), user: async () => CHANGED,
  });
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.data, { id: USER.id, email: USER.email, role: USER.role });
});

test('a token from before tokens carried a version stays valid until a password changes', async (t) => {
  const legacy = jwt.sign({ kind: 'user', id: USER.id }, process.env.JWT_SECRET || 'tarawing-secret-change-in-production');
  const response = await request(t, '/api/auth/me', {
    token: legacy, user: async () => ({ ...USER, token_version: 0 }),
  });
  assert.equal(response.status, 200);
});

test('optional sign-in treats a token from before a password change as a visitor', async (t) => {
  let readingLookups = 0;
  let userId = null;
  const response = await request(t, '/api/consultations', {
    method: 'POST',
    body: { question: 'Still mine?', name: 'Old tab' },
    token: signUserToken(USER),
    user: async () => CHANGED,
    write: async (_sql, params) => { readingLookups += 1; [, userId] = params; },
  });
  assert.equal(response.status, 201);
  assert.equal(readingLookups, 1);
  assert.equal(userId, null);
});

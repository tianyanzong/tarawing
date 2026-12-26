'use strict';
// Two-step sign-in for admins, from switched off to required and back.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const totp = require('../../server/domain/totp');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');

const connectionString = process.env.TEST_DATABASE_URL;
const twoFactorTest = connectionString ? test : test.skip;

twoFactorTest('two-step sign-in is off until a super admin requires it', { timeout: 300000 }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  const { database } = api;
  let address = 0;
  // Each call has its own address, so only the per-name limit applies.
  const call = (method, route, options = {}) => api.call(method, route, {
    ...options, headers: { 'X-Forwarded-For': `203.0.113.${(address += 1) % 250}` },
  });
  const login = (who, code) => call('POST', '/api/admin/login', { body: { ...who, ...(code ? { code } : {}) } });
  const me = async (token) => (await call('GET', '/api/admin/me', { token })).status;
  const ok = async (request) => {
    const response = await request;
    assert.equal(response.status, 200, JSON.stringify(response.body));
    return response.body.data;
  };
  // A step is accepted once, so each test code takes the next unused one.
  const used = new Map();
  const code = (secret) => {
    // The oldest step still accepted stops being so at the next half minute: do not start just before it.
    const left = 30000 - (Date.now() % 30000);
    if (left < 4000) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, left + 50);
    const step = Math.max(totp.stepAt(Date.now()) - 1, (used.get(secret) ?? -1) + 1);
    used.set(secret, step);
    return totp.codeAt(secret, step);
  };
  // The next step is only valid near now: forget what was spent when it runs out.
  const fresh = async (username) => {
    await database.run('UPDATE admins SET totp_last_step=NULL WHERE username=$1', [username]);
    used.clear();
  };

  const helper = { username: 'second-helper', password: 'helper-password-1' };
  let root;
  let rootSecret;
  let recovery;

  await t.test('while off, a password signs in', async () => {
    root = (await ok(login(SUPER_ADMIN))).token;
    assert.equal((await call('POST', '/api/admin/admins', {
      token: root, body: { ...helper, role: 'admin', permissions: ['settings'], currentPassword: SUPER_ADMIN.password },
    })).status, 201);
    assert.deepEqual(await ok(call('GET', '/api/admin/2fa', { token: root })),
      { required: false, enrolled: false, recoveryCodesLeft: 0 });
  });

  await t.test('a super admin must enrol before requiring it', async () => {
    const policy = (body) => call('PUT', '/api/admin/2fa/policy', { token: root, body });
    assert.equal((await policy({ required: true, code: '000000' })).status, 400);
    const setup = (currentPassword) => call('POST', '/api/admin/2fa/setup', { token: root, body: { currentPassword } });
    assert.equal((await setup('wrong-password')).status, 400);
    const { secret, otpauthUrl } = await ok(setup(SUPER_ADMIN.password));
    assert.match(otpauthUrl, /^otpauth:\/\/totp\/Tarawing%20Admin:route-super\?secret=/);
    const stored = await database.one('SELECT totp_pending FROM admins WHERE username=$1', [SUPER_ADMIN.username]);
    assert.ok(!stored.totp_pending.includes(secret), 'the secret is stored encrypted');
    assert.equal((await call('POST', '/api/admin/2fa/confirm', { token: root, body: { code: '000000' } })).status, 400);
    const before = root;
    const done = await ok(call('POST', '/api/admin/2fa/confirm', { token: root, body: { code: code(secret) } }));
    assert.equal(done.recoveryCodes.length, 8);
    assert.equal(await me(before), 401, 'earlier sign-ins end');
    [root, rootSecret, recovery] = [done.token, secret, done.recoveryCodes];
  });

  await t.test('requiring it ends password-only sign-ins', async () => {
    const earlier = (await ok(login(helper))).token;
    const policy = await ok(call('PUT', '/api/admin/2fa/policy', {
      token: root, body: { required: true, code: code(rootSecret) },
    }));
    root = policy.token;
    assert.equal(await me(root), 200);
    assert.equal(await me(earlier), 401);
  });

  await t.test('an enrolled admin needs a code, each usable once', async () => {
    await fresh(SUPER_ADMIN.username);
    assert.deepEqual(await ok(login(SUPER_ADMIN)), { step: 'code' });
    assert.equal((await login({ ...SUPER_ADMIN, password: 'wrong' })).status, 401);
    assert.equal((await login(SUPER_ADMIN, '000000')).status, 401);
    const next = code(rootSecret);
    assert.equal(await me((await ok(login(SUPER_ADMIN, next))).token), 200);
    assert.equal((await login(SUPER_ADMIN, next)).status, 401, 'replayed');
  });

  await t.test('a recovery code works once', async () => {
    assert.ok((await ok(login(SUPER_ADMIN, recovery[0].toUpperCase()))).token);
    assert.equal((await login(SUPER_ADMIN, recovery[0])).status, 401);
    assert.equal((await ok(call('GET', '/api/admin/2fa', { token: root }))).recoveryCodesLeft, 7);
  });

  let helperSecret;
  await t.test('an admin without an authenticator sets one up while signing in', async () => {
    const step = await ok(login(helper));
    assert.equal(step.step, 'setup');
    assert.equal(step.token, undefined);
    assert.equal((await login(helper, '000000')).status, 400);
    const done = await ok(login(helper, code(step.secret)));
    assert.equal(done.recoveryCodes.length, 8);
    assert.equal(await me(done.token), 200);
    helperSecret = step.secret;
  });

  await t.test('a super admin resets a lost authenticator', async () => {
    await fresh(helper.username);
    const session = (await ok(login(helper, code(helperSecret)))).token;
    const listed = await ok(call('GET', '/api/admin/admins', { token: root }));
    const row = listed.find((a) => a.username === helper.username);
    assert.equal(row.twoFactor, true);
    assert.equal(row.totpSecret, undefined);
    assert.equal((await call('POST', `/api/admin/admins/${row.id}/reset-2fa`, { token: session })).status, 403);
    const reset = (id, body) => call('POST', `/api/admin/admins/${id}/reset-2fa`, { token: root, body });
    for (const body of [undefined, { currentPassword: 'not-the-password' }]) {
      const refused = await reset(row.id, body);
      assert.equal(refused.status, 400);
      assert.equal(refused.body.details.code, 'PASSWORD_REQUIRED');
    }
    assert.equal(await me(session), 200, 'nothing was reset without the password');
    const currentPassword = SUPER_ADMIN.password;
    await ok(reset(row.id, { currentPassword }));
    assert.equal(await me(session), 401);
    assert.equal((await ok(login(helper))).step, 'setup');
    const self = listed.find((a) => a.username === SUPER_ADMIN.username);
    const own = await reset(self.id, { currentPassword });
    assert.equal(own.status, 400);
    assert.match(own.body.error, /another super admin/i);
  });

  await t.test('switched off again, a password signs in', async () => {
    await ok(call('PUT', '/api/admin/2fa/policy', { token: root, body: { required: false, code: recovery[1] } }));
    assert.equal(await me((await ok(login(helper))).token), 200);
  });
});

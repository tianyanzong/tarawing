'use strict';
// Guessing is limited where it comes from, so nobody can lock someone else out by
// failing to sign in as them. A guess at one account from many places is slowed.
const assert = require('node:assert/strict');
const test = require('node:test');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');
const { serverRequire } = require('./support/serviceDatabase');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const from = (ip) => ({ 'X-Forwarded-For': ip });

test('attempts at one account from many places are slowed more and more, never refused', () => {
  const { attemptDelayMs } = serverRequire('./domain/signInDelay');
  assert.equal(attemptDelayMs(1), 0);
  assert.equal(attemptDelayMs(10), 0);
  assert.ok(attemptDelayMs(11) > 0);
  assert.ok(attemptDelayMs(15) > attemptDelayMs(11));
  assert.equal(attemptDelayMs(1000), attemptDelayMs(100000));
  assert.ok(attemptDelayMs(100000) <= 3000);
});

test('an IPv6 visitor is counted by network, an IPv4 one by address', () => {
  const { addressKey } = serverRequire('./utils/proxy');
  assert.equal(addressKey('203.0.113.7'), '203.0.113.7');
  assert.equal(addressKey('::ffff:203.0.113.7'), '203.0.113.7');
  assert.equal(addressKey('2001:db8:1:2::1'), addressKey('2001:db8:1:2:ffff:eeee:1:9'));
  assert.equal(addressKey('2001:DB8:1:2::1'), addressKey('2001:db8:0001:0002::5'));
  assert.notEqual(addressKey('2001:db8:1:2::1'), addressKey('2001:db8:1:3::1'));
  assert.equal(addressKey('::1'), addressKey('0:0:0:0:0:0:0:1'));
  assert.equal(addressKey(undefined), 'unknown');
});

dbTest('sign-in limits', { timeout: 300000 }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  const { call } = api;
  const email = 'victim@example.test';
  const password = 'the-real-password';
  const register = await call('POST', '/api/auth/register', { body: { name: 'V', email, password }, headers: from('192.0.2.1') });
  assert.equal(register.status, 201);
  const login = (ip, secret, who = email) => call('POST', '/api/auth/login', { body: { email: who, password: secret }, headers: from(ip) });
  const adminLogin = (ip, secret) => call('POST', '/api/admin/login', {
    body: { username: SUPER_ADMIN.username, password: secret }, headers: from(ip),
  });

  await t.test('someone who fails again and again is refused, the owner elsewhere is not', async () => {
    const statuses = [];
    for (let i = 0; i < 10; i += 1) statuses.push((await login('198.51.100.1', `guess-${i}`)).status);
    assert.deepEqual(statuses, [...Array(8).fill(401), 429, 429]);
    assert.equal((await login('198.51.100.2', password)).status, 200);
  });

  await t.test('the same holds for an admin name', async () => {
    const statuses = [];
    for (let i = 0; i < 12; i += 1) statuses.push((await adminLogin('198.51.100.3', `guess-${i}`)).status);
    assert.equal(statuses.at(-1), 429);
    assert.equal(statuses.filter((status) => status === 401).length, 10);
    assert.equal((await adminLogin('198.51.100.4', SUPER_ADMIN.password)).status, 200);
  });

  await t.test('an extra email in an admin sign-in does not hide which admin is guessed', async () => {
    const statuses = [];
    for (let i = 0; i < 12; i += 1) {
      statuses.push((await call('POST', '/api/admin/login', {
        body: { username: SUPER_ADMIN.username, password: 'guess', email: `x${i}@example.test` }, headers: from('198.51.100.7'),
      })).status);
    }
    assert.equal(statuses.filter((status) => status === 401).length, 10, statuses.join());
  });

  await t.test('signing in clears the failures before it', async () => {
    for (let i = 0; i < 7; i += 1) assert.equal((await login('198.51.100.5', 'typo')).status, 401);
    assert.equal((await login('198.51.100.5', password)).status, 200);
    for (let i = 0; i < 7; i += 1) assert.equal((await login('198.51.100.5', 'typo')).status, 401, `after ${i}`);
  });

  await t.test('one address still has a limit over all accounts, which signing in does not clear', async () => {
    const statuses = [];
    for (let i = 0; i < 21; i += 1) {
      statuses.push(i % 5 === 4
        ? (await login('198.51.100.6', password)).status
        : (await login('198.51.100.6', 'guess', `nobody${i}@example.test`)).status);
    }
    assert.equal(statuses.at(-1), 429);
  });

  await t.test('a mailbox gets a few links however many places ask, and that does not stop signing in', async () => {
    const statuses = [];
    for (let i = 0; i < 9; i += 1) {
      statuses.push((await call('POST', '/api/auth/forgot-password', { body: { email }, headers: from(`198.51.100.${20 + i}`) })).status);
    }
    assert.deepEqual(statuses, [...Array(8).fill(200), 429]);
    assert.equal((await login('198.51.100.40', password)).status, 200);
  });
});

'use strict';
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
// An address nobody registered must cost as much work as a wrong password, or
// the time an answer takes tells which addresses have an account.
process.env.DATABASE_URL ||= 'postgresql://unused:unused@127.0.0.1:1/unused';
process.env.JWT_SECRET ||= 'unit-test-jwt-secret';
const assert = require('node:assert/strict');
const test = require('node:test');
const bcrypt = serverRequire('bcryptjs');
const { db } = serverRequire('./db');
const accounts = serverRequire('./services/accountService');
const adminAccounts = serverRequire('./services/adminAccountService');

for (const [who, login] of [
  ['a customer', () => accounts.login({ email: 'nobody@example.test', password: 'guess' })],
  ['an admin', () => adminAccounts.login({ username: 'nobody', password: 'guess' })],
]) {
  test(`${who} that does not exist still has a password compared`, async (t) => {
    t.mock.method(db, 'one', async () => null);
    const compare = t.mock.method(bcrypt, 'compare');
    await assert.rejects(login(), (error) => error.status === 401);
    assert.equal(compare.mock.callCount(), 1);
    assert.equal(bcrypt.getRounds(compare.mock.calls[0].arguments[1]), 10);
  });
}

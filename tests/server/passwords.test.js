'use strict';
// Hashing takes a large part of a second, so it is done beside the server.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const assert = require('node:assert/strict');
const test = require('node:test');
const bcrypt = serverRequire('bcryptjs');
const {
  closePasswordWorkers, comparePassword, hashPassword, passwordMatches,
} = serverRequire('./utils/passwords');

test.after(() => closePasswordWorkers());

test('a password is hashed at cost 10 and recognised again', async () => {
  const hash = await hashPassword('correct horse');
  assert.equal(bcrypt.getRounds(hash), 10);
  assert.ok(await bcrypt.compare('correct horse', hash));
  assert.equal(await comparePassword('correct horse', hash), true);
  assert.equal(await comparePassword('wrong', hash), false);
});

test('hashes stored by the older version still count', async () => {
  const old = (await bcrypt.hash('correct horse', 10)).replace(/^\$2b\$/, '$2a$');
  assert.equal(await passwordMatches('correct horse', { password: old }), true);
  assert.equal(await passwordMatches('correct horse', null), false);
});

test('others are served while many passwords are checked', async () => {
  const hash = await hashPassword('correct horse');
  let longest = 0;
  let last = performance.now();
  const timer = setInterval(() => {
    longest = Math.max(longest, performance.now() - last);
    last = performance.now();
  }, 5);
  await Promise.all(Array.from({ length: 12 }, () => comparePassword('wrong', hash)));
  clearInterval(timer);
  // On the server's own thread twelve at once held everything up for over a second.
  assert.ok(longest < 500, `other work waited ${Math.round(longest)} ms`);
});

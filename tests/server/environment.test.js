'use strict';
// No secret has a built-in value, production refuses weak ones, and demo data goes
// only where it was asked for.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const test = require('node:test');
const { serverRequire } = require('./support/serviceDatabase');

const { demoDataProblem, environmentProblems, environmentWarnings } = serverRequire('./utils/environment');
const strong = 'a1b2c3d4'.repeat(4);
const production = {
  NODE_ENV: 'production', JWT_SECRET: strong, ADMIN_TOKEN: 'a-long-admin-password', SETTINGS_ENCRYPTION_KEY: strong,
};

test('a complete production environment has no problems', () => {
  assert.deepEqual(environmentProblems(production), []);
});

for (const [what, change, expected] of [
  ['no JWT_SECRET', { JWT_SECRET: '' }, /JWT_SECRET/],
  ['a placeholder JWT_SECRET', { JWT_SECRET: 'CHANGE_ME_32_PLUS_RANDOM_CHARS__' }, /JWT_SECRET/],
  ['a JWT_SECRET of 31 characters', { JWT_SECRET: strong.slice(1) }, /JWT_SECRET.*32/],
  ['the old built-in JWT_SECRET', { JWT_SECRET: 'tarawing-secret-change-in-production' }, /JWT_SECRET/],
  ['a placeholder SETTINGS_ENCRYPTION_KEY', { SETTINGS_ENCRYPTION_KEY: 'CHANGE_ME' }, /SETTINGS_ENCRYPTION_KEY/],
  ['no ADMIN_TOKEN', { ADMIN_TOKEN: '' }, /ADMIN_TOKEN/],
  ['a short ADMIN_TOKEN', { ADMIN_TOKEN: 'short' }, /ADMIN_TOKEN/],
  ['the old built-in ADMIN_TOKEN', { ADMIN_TOKEN: 'tarawing-admin-2026' }, /ADMIN_TOKEN/],
  ['DB_REINIT', { DB_REINIT: 'true' }, /DB_REINIT/],
  ['demo data', { SEED_DEMO_DATA: 'true' }, /SEED_DEMO_DATA/],
]) {
  test(`production is refused with ${what}`, () => {
    const problems = environmentProblems({ ...production, ...change });
    assert.equal(problems.length, 1, problems.join(' | '));
    assert.match(problems[0], expected);
  });
}

test('an unset SETTINGS_ENCRYPTION_KEY is allowed: JWT_SECRET is used', () => {
  assert.deepEqual(environmentProblems({ ...production, SETTINGS_ENCRYPTION_KEY: '' }), []);
});

test('a short SETTINGS_ENCRYPTION_KEY only warns: replacing it would lose the stored keys', () => {
  const short = { ...production, SETTINGS_ENCRYPTION_KEY: 'an-older-short-key' };
  assert.deepEqual(environmentProblems(short), []);
  assert.match(environmentWarnings(short)[0], /SETTINGS_ENCRYPTION_KEY/);
  assert.deepEqual(environmentWarnings(production), []);
});

test('development needs its own JWT_SECRET, of any length', () => {
  assert.deepEqual(environmentProblems({ NODE_ENV: 'development', JWT_SECRET: 'short-but-mine' }), []);
  assert.match(environmentProblems({ NODE_ENV: 'development' })[0], /JWT_SECRET/);
});

test('demo data goes only into a local or test database', () => {
  for (const url of [
    'postgresql://u:p@localhost:5432/tarawing', 'postgresql://u:p@127.0.0.1/tarawing', 'postgresql://u:p@[::1]:5432/tarawing',
    'postgresql://u:p@db.example.test/tarawing_test',
  ]) assert.equal(demoDataProblem({ DATABASE_URL: url }), null, url);
  for (const url of ['postgresql://u:p@192.0.2.9:5432/tarawing', 'postgresql://u:p@localhost.example.com/tarawing', '', 'nonsense']) {
    assert.match(demoDataProblem({ DATABASE_URL: url }), /demo data/i, url);
  }
});

test('the server does not start without JWT_SECRET', () => {
  const server = path.join(__dirname, '..', '..', 'server');
  const run = spawnSync(process.execPath, ['server.js'], {
    cwd: server, encoding: 'utf8', timeout: 60000,
    // Port 9 answers nobody, so nothing is written even if the check is missing.
    env: { ...process.env, NODE_ENV: 'development', JWT_SECRET: '', DATABASE_URL: 'postgresql://u:p@127.0.0.1:9/none_test', DB_REINIT: 'false' },
  });
  assert.equal(run.status, 1);
  assert.match(run.stdout + run.stderr, /JWT_SECRET/);
});

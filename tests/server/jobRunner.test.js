'use strict';
// How a runner keeps its lease on a job while the database is slow to answer.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { setTimeout: wait } = require('node:timers/promises');
const { createRunner } = serverRequire('./services/jobRunner');

/** One job, and a database that answers a renewal only when `answer` or `refuse` is called. */
function slowDatabase() {
  let job = { id: 'job_1', kind: 'a', payload: {}, attempts: 1, max_attempts: 3 };
  const renewals = [];
  return {
    renewals,
    one: async () => { const next = job; job = null; return next; },
    run: (sql) => {
      if (!sql.includes('SET locked_until')) return Promise.resolve({ rowCount: 1 });
      return new Promise((resolve, reject) => {
        renewals.push({ answer: () => resolve({ rowCount: 1 }), refuse: () => reject(new Error('timeout')) });
      });
    },
  };
}

function startJob(t) {
  const database = slowDatabase();
  let finish;
  const work = new Promise((resolve) => { finish = resolve; });
  const runner = createRunner({
    lanes: [{ kinds: ['a'], width: 1 }], handlers: { a: { delaysMs: [1000], run: () => work } },
    database, pollMs: 60_000, leaseMs: 60,
  });
  runner.start();
  t.after(async () => { finish(); await runner.stop(); });
  return { ...database, finish, runner };
}

test('a renewal that has no answer yet is not joined by others', async (t) => {
  const { renewals } = startJob(t);
  await wait(200);
  assert.equal(renewals.length, 1);
});

test('a late answer is followed at once by a fresh renewal, for its lease is already old', async (t) => {
  const { renewals } = startJob(t);
  await wait(200);
  renewals[0].answer();
  await wait(5);
  assert.equal(renewals.length, 2);
});

test('renewing goes on after one that failed', async (t) => {
  t.mock.method(console, 'log', () => {});
  const { renewals } = startJob(t);
  await wait(200);
  renewals[0].refuse();
  await wait(100);
  assert.equal(renewals.length, 2);
});

test('no renewal is asked for once the work has ended', async (t) => {
  const { renewals, finish, runner } = startJob(t);
  await wait(200);
  finish();
  await runner.stop();
  renewals[0].answer();
  await wait(100);
  assert.equal(renewals.length, 1);
});

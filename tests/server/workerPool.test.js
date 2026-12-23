'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { createWorkerPool } = serverRequire('./utils/workerPool');

const FILE = path.join(__dirname, 'support', 'poolWorker.js');
const pool = (t, options) => {
  const made = createWorkerPool({ file: FILE, size: 1, maxQueue: 5, timeoutMs: 20000, ...options });
  t.after(() => made.close());
  return made;
};

test('work runs in another thread and gives its result back', async (t) => {
  const workers = pool(t);
  assert.notEqual(await workers.run('thread'), 0);
  assert.deepEqual(await workers.run('echo', { a: [1, 'two'] }), { a: [1, 'two'] });
});

test('a task that throws rejects with its message, and the worker goes on', async (t) => {
  const workers = pool(t);
  const before = await workers.run('thread');
  await assert.rejects(workers.run('fail'), /no such luck/);
  assert.equal(await workers.run('thread'), before);
});

test('waiting work is done in order; beyond the limit it is refused at once', async (t) => {
  const workers = pool(t, { maxQueue: 2 });
  const accepted = [workers.run('spin', 200), workers.run('echo', 1), workers.run('echo', 2)];
  await assert.rejects(workers.run('echo', 3), { code: 'POOL_BUSY' });
  assert.deepEqual(await Promise.all(accepted), ['done', 1, 2]);
});

test('work that takes too long is stopped, and the next task gets a new worker', async (t) => {
  const workers = pool(t, { timeoutMs: 1500 });
  const stuck = assert.rejects(workers.run('spin', 60000), { code: 'POOL_TIMEOUT' });
  const next = workers.run('echo', 'after');
  await stuck;
  assert.equal(await next, 'after');
});

test('a worker that dies fails its own task only', async (t) => {
  const workers = pool(t);
  const dying = assert.rejects(workers.run('exit'), /stopped/);
  const next = workers.run('echo', 'after');
  await dying;
  assert.equal(await next, 'after');
});

test('input that cannot be sent to a worker fails alone', async (t) => {
  const workers = pool(t);
  await assert.rejects(workers.run('echo', () => {}));
  assert.equal(await workers.run('echo', 'after'), 'after');
});

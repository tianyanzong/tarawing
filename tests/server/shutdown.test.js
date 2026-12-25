'use strict';
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const assert = require('node:assert/strict');
const http = require('node:http');
const test = require('node:test');

const { createShutdown } = serverRequire('./utils/shutdown');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function listening(handler) {
  const server = http.createServer(handler).listen(0, '127.0.0.1');
  // Settles when the first request is really here; a busy machine may need longer than any fixed wait.
  const arrived = new Promise((resolve) => server.once('request', resolve));
  await new Promise((resolve) => server.once('listening', resolve));
  return { server, url: `http://127.0.0.1:${server.address().port}`, arrived };
}

test('a request being answered is finished before anything is closed', async () => {
  const order = [];
  const { server, url, arrived } = await listening(async (_req, res) => {
    await wait(150);
    order.push('answered');
    res.end('done');
  });
  const answer = fetch(url).then((response) => response.text());
  await arrived;
  let code;
  const shutdown = createShutdown({
    server, timeoutMs: 5000, exit: (value) => { code = value; },
    steps: [async () => order.push('jobs'), async () => order.push('database')],
  });
  const first = shutdown('SIGTERM');
  assert.equal(shutdown('SIGINT'), first, 'a second signal does not start again');
  await assert.rejects(fetch(url), 'no new request is taken');
  await first;
  assert.equal(await answer, 'done');
  assert.deepEqual(order, ['answered', 'jobs', 'database']);
  assert.equal(code, 0);
});

test('a step that fails does not keep the next one from running', async () => {
  const { server } = await listening((_req, res) => res.end());
  const order = [];
  let code;
  await createShutdown({
    server, timeoutMs: 5000, exit: (value) => { code = value; }, logger: { info() {}, error() {} },
    steps: [async () => { throw new Error('stuck'); }, async () => order.push('database')],
  })('SIGTERM');
  assert.deepEqual(order, ['database']);
  assert.equal(code, 1);
});

test('work that never ends is given up on', async (t) => {
  const { server, url, arrived } = await listening(() => {});
  t.after(() => server.closeAllConnections());
  fetch(url).catch(() => {});
  await arrived;
  const code = await new Promise((resolve) => {
    createShutdown({ server, timeoutMs: 100, exit: resolve, steps: [], logger: { info() {}, error() {} } })('SIGTERM');
  });
  assert.equal(code, 1);
});

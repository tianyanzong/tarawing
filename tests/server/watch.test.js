'use strict';
// The monitor mails the admin when the site stops answering, and when it is back.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { createWatcher } = serverRequire('./services/watchService');

const API = 'http://server:3301/api/health';
const SETTINGS = { adminNotifyEmail: 'owner@example.test', smtp: { enabled: true, host: 'smtp.test', fromEmail: 'site@example.test' } };

function setup({ settings = () => SETTINGS, sendFails = () => false } = {}) {
  const world = { down: new Set(), mails: [], logs: [] };
  const watcher = createWatcher({
    urls: [API, 'http://client:3300/'],
    probe: async (url) => (world.down.has(url) ? 'answered 503' : null),
    loadSettings: async () => settings(),
    send: async (_smtp, to, content) => {
      if (sendFails()) throw new Error('mail server unreachable');
      world.mails.push({ to, ...content });
    },
    log: { info: () => {}, warn: (m) => world.logs.push(m), error: (m) => world.logs.push(m) },
  });
  const ticks = async (count) => { for (let i = 0; i < count; i += 1) await watcher.tick(); };
  return { world, ticks };
}

test('one mail after three failed rounds, and one when the site is back', async () => {
  const { world, ticks } = setup();
  await ticks(1);
  world.down.add(API);
  await ticks(2);
  assert.equal(world.mails.length, 0, 'a restart is not an outage');
  await ticks(4);
  assert.equal(world.mails.length, 1);
  assert.equal(world.mails[0].to, 'owner@example.test');
  assert.match(world.mails[0].subject, /not answering/);
  assert.match(world.mails[0].body, /api\/health.*answered 503/);

  world.down.clear();
  await ticks(3);
  assert.equal(world.mails.length, 2);
  assert.match(world.mails[1].subject, /answering again/);
});

test('a short interruption sends nothing', async () => {
  const { world, ticks } = setup();
  world.down.add(API);
  await ticks(2);
  world.down.clear();
  await ticks(1);
  world.down.add(API);
  await ticks(2);
  assert.equal(world.mails.length, 0);
});

test('the last mail settings read are used once the database is gone', async () => {
  let reachable = true;
  const { world, ticks } = setup({ settings: () => { if (!reachable) throw new Error('no database'); return SETTINGS; } });
  await ticks(1);
  reachable = false;
  world.down.add(API);
  await ticks(3);
  assert.equal(world.mails.length, 1);
});

test('a mail that could not be sent is tried again', async () => {
  let failing = true;
  const { world, ticks } = setup({ sendFails: () => failing });
  world.down.add(API);
  await ticks(4);
  assert.equal(world.mails.length, 0);
  failing = false;
  await ticks(2);
  assert.equal(world.mails.length, 1);
});

test('without an address or SMTP it says so in the log', async () => {
  const { world, ticks } = setup({ settings: () => ({ smtp: { enabled: false } }) });
  world.down.add(API);
  await ticks(3);
  assert.equal(world.mails.length, 0);
  assert.ok(world.logs.some((line) => /cannot be mailed/.test(line)));
});

test('the monitor container does not inherit the API health check', () => {
  const compose = fs.readFileSync(path.join(__dirname, '..', '..', 'deploy', 'app', 'compose.yml'), 'utf8').replace(/\r\n/g, '\n');
  const monitor = compose.slice(compose.indexOf('\n  monitor:'), compose.indexOf('\nnetworks:'));
  assert.match(monitor, /command: \["node", "scripts\/watch\.js"\]/);
  // The image checks port 3301, which the monitor never opens: a deployment would fail.
  assert.match(monitor, /healthcheck:\n\s+disable: true/);
});

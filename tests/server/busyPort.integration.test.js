'use strict';
const assert = require('node:assert/strict');
const net = require('node:net');
const test = require('node:test');
const { startApiServer } = require('./support/apiServer');

const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
serverRequire('dotenv').config({ quiet: true });

const connectionString = process.env.TEST_DATABASE_URL;
const portTest = connectionString ? test : test.skip;

portTest('a port that is taken ends the server instead of leaving it running unheard', async (t) => {
  const other = net.createServer().listen(0);
  await new Promise((resolve) => { other.once('listening', resolve); });
  t.after(() => other.close());

  await assert.rejects(
    startApiServer(connectionString, { env: { PORT: String(other.address().port) } }).then((server) => server.stop()),
    /exited with 1 before listening[\s\S]*EADDRINUSE/,
  );
});

portTest('a call that gets no answer says what became of the server and what it last wrote', async () => {
  const api = await startApiServer(connectionString);
  await api.stop();
  await assert.rejects(
    api.call('GET', '/api/health'),
    /GET \/api\/health got no answer \(ECONNREFUSED\)\. The API has ended[\s\S]*Tarawing API listening/,
  );
});

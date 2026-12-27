'use strict';
// A database that cannot be reached in time is a busy moment, not a fault of the request.
const assert = require('node:assert/strict');
const net = require('node:net');
const test = require('node:test');
const { serverRequire } = require('./support/serviceDatabase');

const express = serverRequire('express');
const { Pool } = serverRequire('pg');
const { ah, errorHandler } = serverRequire('./utils/http');

const listen = (server) => new Promise((resolve) => { server.listen(0, '127.0.0.1', () => resolve(server.address().port)); });

test('no connection to the database in time is answered with 503 and a request to try again', async (t) => {
  const sockets = new Set();
  // Takes the connection and never says a word, like a database on a machine that is overloaded.
  const silent = net.createServer((socket) => { sockets.add(socket); socket.on('error', () => {}); });
  const pool = new Pool({ host: '127.0.0.1', port: await listen(silent), user: 'x', database: 'x', max: 1, connectionTimeoutMillis: 100 });
  const app = express();
  app.get('/busy', ah(async (_req, res) => { await pool.query('SELECT 1'); res.json({}); }));
  app.get('/broken', ah(async () => { throw new Error('timeout exceeded when adding up'); }));
  app.use(errorHandler);
  const http = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => { http.once('listening', resolve); });
  t.after(async () => {
    http.closeAllConnections();
    http.close();
    for (const socket of sockets) socket.destroy();
    silent.close();
    await pool.end();
  });
  const get = (path) => fetch(`http://127.0.0.1:${http.address().port}${path}`);

  // The first waits for the database itself, the second for a free place in the pool: two different errors.
  for (const answer of await Promise.all([get('/busy'), get('/busy')])) {
    assert.equal(answer.status, 503);
    assert.equal(answer.headers.get('retry-after'), '5');
    assert.deepEqual(await answer.json(), { error: 'The site is very busy right now. Please try again in a moment.' });
  }
  assert.equal((await get('/broken')).status, 500, 'any other error is still a fault');
});

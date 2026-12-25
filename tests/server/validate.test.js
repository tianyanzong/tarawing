'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const assert = require('node:assert/strict');
const test = require('node:test');
const express = serverRequire('express');
const { z } = serverRequire('zod');
const { validate } = serverRequire('./middlewares/validate');

async function serve(t) {
  const app = express();
  app.use(express.json());
  app.get('/days', validate(z.object({ days: z.coerce.number().default(7) }), 'query'), (req, res) => res.json(req.validQuery));
  app.post('/note', validate(z.object({ note: z.string().default('none') })), (req, res) => res.json(req.body));
  app.post('/name', validate(z.object({ name: z.string() })), (req, res) => res.json(req.body));
  app.use((err, _req, res, _next) => res.status(500).json({ error: err.message }));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await new Promise((resolve) => { server.once('listening', resolve); });
  return async (method, path) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, { method });
    return { status: response.status, body: await response.json() };
  };
}

test('a checked query is handed on converted and with its defaults', async (t) => {
  const call = await serve(t);
  assert.deepEqual(await call('GET', '/days?days=30&other=1'), { status: 200, body: { days: 30 } });
  assert.deepEqual(await call('GET', '/days'), { status: 200, body: { days: 7 } });
  assert.equal((await call('GET', '/days?days=soon')).status, 400);
});

test('a request without a body is checked as an empty one', async (t) => {
  const call = await serve(t);
  assert.deepEqual(await call('POST', '/note'), { status: 200, body: { note: 'none' } });
  const { status, body } = await call('POST', '/name');
  assert.equal(status, 400);
  assert.equal(body.details[0].path, 'name');
});

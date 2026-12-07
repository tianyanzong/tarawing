'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);

// `req.ip` is the visitor's address as the nearest proxy saw it, and an address a
// client puts at the front of X-Forwarded-For is not believed.
const assert = require('node:assert/strict');
const test = require('node:test');
const express = serverRequire('express');
const { trustedProxyHops } = serverRequire('./utils/proxy');

test('the number of trusted proxies comes from TRUST_PROXY and defaults to one', () => {
  assert.equal(trustedProxyHops(undefined), 1);
  assert.equal(trustedProxyHops(''), 1);
  assert.equal(trustedProxyHops('0'), 0);
  assert.equal(trustedProxyHops('2'), 2);
  assert.equal(trustedProxyHops(' 2 '), 2);
  assert.equal(trustedProxyHops('true'), 1);
  assert.equal(trustedProxyHops('-1'), 1);
  assert.equal(trustedProxyHops('99'), 5);
});

async function ipSeen(hops, forwarded) {
  const app = express();
  app.set('trust proxy', hops);
  app.get('/ip', (req, res) => res.json({ ip: req.ip }));
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/ip`, {
      headers: forwarded ? { 'x-forwarded-for': forwarded } : {},
    });
    return (await res.json()).ip;
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('behind one proxy the address it added is used, not one the client wrote', async () => {
  assert.equal(await ipSeen(1, '203.0.113.9'), '203.0.113.9');
  assert.equal(await ipSeen(1, '6.6.6.6, 203.0.113.9'), '203.0.113.9');
});

test('with two proxies the entry before the last is used', async () => {
  assert.equal(await ipSeen(2, '6.6.6.6, 203.0.113.9, 10.0.0.2'), '203.0.113.9');
});

test('without a proxy header, or with none trusted, the connection address is used', async () => {
  assert.match(await ipSeen(1), /127\.0\.0\.1$/);
  assert.match(await ipSeen(0, '203.0.113.9'), /127\.0\.0\.1$/);
});

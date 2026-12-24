'use strict';
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const assert = require('node:assert/strict');
const test = require('node:test');

const { cookieName, sessionToken, setSession } = serverRequire('./utils/sessionCookie');

const request = (method, headers) => ({ method, headers, get: (name) => headers[name.toLowerCase()] });
const inProduction = (t) => {
  const before = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  t.after(() => { if (before === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = before; });
};

test('in production the cookie is tied to this host and to HTTPS', (t) => {
  inProduction(t);
  assert.equal(cookieName('admin'), '__Host-tarawing_admin');
  let written;
  const token = `x.${Buffer.from(JSON.stringify({ exp: 2000000000 })).toString('base64url')}.y`;
  const answer = setSession({ cookie: (...args) => { written = args; } }, 'admin', { token, role: 'super' });
  assert.deepEqual(answer, { role: 'super', expiresAt: 2000000000000 });
  const [name, value, options] = written;
  assert.equal(name, '__Host-tarawing_admin');
  assert.equal(value, token);
  assert.deepEqual({ ...options, expires: options.expires.getTime() }, {
    httpOnly: true, sameSite: 'strict', secure: true, path: '/', expires: 2000000000000,
  });
});

test('an answer without a token sets nothing', () => {
  assert.deepEqual(setSession({ cookie: () => assert.fail('no cookie') }, 'admin', { step: 'code' }), { step: 'code' });
});

test('the right cookie is found among others', () => {
  const cookie = 'a=1; tarawing_user=u.v.w; tarawing_admin=x.y.z';
  assert.equal(sessionToken(request('GET', { cookie }), 'admin'), 'x.y.z');
  assert.equal(sessionToken(request('GET', { cookie }), 'user'), 'u.v.w');
  assert.equal(sessionToken(request('GET', {}), 'user'), '');
  assert.equal(sessionToken(request('GET', { cookie: 'xtarawing_user=no' }), 'user'), '');
});

test('anything but reading needs our header', () => {
  const cookie = 'tarawing_user=u.v.w';
  for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) {
    assert.equal(sessionToken(request(method, { cookie }), 'user'), '');
    assert.equal(sessionToken(request(method, { cookie, 'x-tarawing-client': 'web' }), 'user'), 'u.v.w');
  }
});

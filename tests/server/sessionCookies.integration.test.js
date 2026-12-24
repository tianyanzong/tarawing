'use strict';
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
// Who is signed in travels in a cookie that scripts cannot read; the page is told
// only when it ends. Raw requests, because the shared helper hides the cookies.
const assert = require('node:assert/strict');
const test = require('node:test');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');

const connectionString = process.env.TEST_DATABASE_URL;
const PERSON = { name: 'Cookie Person', email: 'cookie@example.test', password: 'cookie-password' };

test('sign-ins are kept in cookies that scripts cannot read', { skip: !connectionString && 'TEST_DATABASE_URL is not set' }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  const send = async (method, route, { body, cookie, headers = {} } = {}) => {
    const response = await fetch(`${api.url}${route}`, {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: response.status, body: await response.json(), cookies: response.headers.getSetCookie() };
  };
  const OURS = { 'X-Tarawing-Client': 'web' };
  const pair = (response) => response.cookies[0].split(';')[0];

  await t.test('an admin sign-in sets the cookie and answers without the token', async () => {
    const login = await send('POST', '/api/admin/login', { body: SUPER_ADMIN });
    assert.equal(login.status, 200);
    assert.equal(login.cookies.length, 1);
    assert.match(login.cookies[0], /^tarawing_admin=/);
    assert.match(login.cookies[0], /; HttpOnly/);
    assert.match(login.cookies[0], /; SameSite=Strict/);
    assert.equal(login.body.data.token, undefined);
    const hours = (login.body.data.expiresAt - Date.now()) / 3600e3;
    assert.ok(hours > 11.9 && hours <= 12, `${hours} hours`);
    assert.equal((await send('GET', '/api/admin/me', { cookie: pair(login) })).status, 200);
  });

  await t.test('a change needs the header that another site cannot send', async () => {
    const cookie = pair(await send('POST', '/api/admin/login', { body: SUPER_ADMIN }));
    const body = { currentPassword: 'wrong-password', newPassword: 'another-password' };
    assert.equal((await send('POST', '/api/admin/change-password', { cookie, body })).status, 401);
    const ours = await send('POST', '/api/admin/change-password', { cookie, body, headers: OURS });
    assert.equal(ours.status, 400, 'signed in, and told that the password is wrong');
  });

  await t.test('a token in a header is no longer a sign-in', async () => {
    const token = pair(await send('POST', '/api/admin/login', { body: SUPER_ADMIN })).split('=')[1];
    assert.equal((await send('GET', '/api/admin/me', { headers: { Authorization: `Bearer ${token}` } })).status, 401);
  });

  await t.test('a customer: registering, reading, a new password and signing out', async () => {
    const registered = await send('POST', '/api/auth/register', { body: PERSON });
    assert.equal(registered.body.data.token, undefined);
    assert.match(registered.cookies[0], /^tarawing_user=.*HttpOnly/);
    const cookie = pair(registered);
    assert.equal((await send('GET', '/api/auth/me', { cookie })).body.data.email, PERSON.email);
    assert.equal((await send('GET', '/api/admin/me', { cookie: cookie.replace('tarawing_user', 'tarawing_admin') })).status, 401);

    const changed = await send('POST', '/api/auth/change-password', {
      cookie, headers: OURS, body: { currentPassword: PERSON.password, newPassword: 'cookie-password-2' },
    });
    assert.equal(changed.body.data.token, undefined);
    assert.equal((await send('GET', '/api/auth/me', { cookie })).status, 401, 'the old sign-in has ended');
    assert.equal((await send('GET', '/api/auth/me', { cookie: pair(changed) })).status, 200);

    const out = await send('POST', '/api/auth/logout', { cookie: pair(changed), headers: OURS });
    assert.equal(out.status, 200);
    assert.match(out.cookies[0], /^tarawing_user=;.*Expires=Thu, 01 Jan 1970/);
    const adminOut = await send('POST', '/api/admin/logout', { headers: OURS });
    assert.match(adminOut.cookies[0], /^tarawing_admin=;.*Expires=Thu, 01 Jan 1970/);
  });

  await t.test('signing out everywhere ends every sign-in of a customer, this one too', async () => {
    const login = () => send('POST', '/api/auth/login', { body: { email: PERSON.email, password: 'cookie-password-2' } });
    const [here, elsewhere] = [pair(await login()), pair(await login())];
    assert.equal((await send('POST', '/api/auth/logout-everywhere', { cookie: here })).status, 401, 'not for another site');
    const out = await send('POST', '/api/auth/logout-everywhere', { cookie: here, headers: OURS });
    assert.equal(out.status, 200, JSON.stringify(out.body));
    assert.match(out.cookies[0], /^tarawing_user=;.*Expires=Thu, 01 Jan 1970/);
    for (const cookie of [here, elsewhere]) assert.equal((await send('GET', '/api/auth/me', { cookie })).status, 401);
    assert.equal((await send('GET', '/api/auth/me', { cookie: pair(await login()) })).status, 200);
  });

  await t.test('signing out everywhere ends every sign-in of an admin and is recorded', async () => {
    const login = () => send('POST', '/api/admin/login', { body: SUPER_ADMIN });
    const [here, elsewhere] = [pair(await login()), pair(await login())];
    const out = await send('POST', '/api/admin/logout-everywhere', { cookie: here, headers: OURS });
    assert.equal(out.status, 200, JSON.stringify(out.body));
    assert.match(out.cookies[0], /^tarawing_admin=;/);
    for (const cookie of [here, elsewhere]) assert.equal((await send('GET', '/api/admin/me', { cookie })).status, 401);
    const { c } = await api.database.one("SELECT COUNT(*)::int AS c FROM audit_logs WHERE action='admin.logout_everywhere'");
    assert.equal(c, 1);
  });

  await t.test('a draw sent by another site does not land in the account', async () => {
    const cookie = pair(await send('POST', '/api/auth/login', { body: { email: PERSON.email, password: 'cookie-password-2' } }));
    const draw = { type: 'tarot' };
    const foreign = await send('POST', '/api/readings', { cookie, body: draw });
    const own = await send('POST', '/api/readings', { cookie, body: draw, headers: OURS });
    const owner = async (id) => (await api.database.one('SELECT user_id FROM readings WHERE id=$1', [id])).user_id;
    assert.equal(await owner(foreign.body.data.id), null);
    assert.ok(await owner(own.body.data.id));
  });
});

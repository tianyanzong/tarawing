'use strict';
// A customer sees where they are signed in and can end one of those sign-ins.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const assert = require('node:assert/strict');
const test = require('node:test');
const { JWT_SECRET, startApiServer } = require('./support/apiServer');

const jwt = serverRequire('jsonwebtoken');
const connectionString = process.env.TEST_DATABASE_URL;
const OURS = { 'X-Tarawing-Client': 'web' };
const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const ANN = { name: 'Ann', email: 'ann-devices@example.test', password: 'ann-password' };
const BOB = { name: 'Bob', email: 'bob-devices@example.test', password: 'bob-password' };

test('signed-in devices', { skip: !connectionString && 'TEST_DATABASE_URL is not set' }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  const send = async (method, route, { body, cookie, agent = CHROME } = {}) => {
    const response = await fetch(`${api.url}${route}`, {
      method,
      headers: { ...OURS, 'User-Agent': agent, ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: response.status, body: await response.json(), cookie: response.headers.getSetCookie()[0]?.split(';')[0] };
  };
  const login = async (who, agent) => (await send('POST', '/api/auth/login', { body: { email: who.email, password: who.password }, agent })).cookie;
  const listed = async (cookie) => (await send('GET', '/api/auth/sessions', { cookie })).body.data;
  const signedIn = async (cookie) => (await send('GET', '/api/auth/me', { cookie })).status === 200;

  const laptop = (await send('POST', '/api/auth/register', { body: ANN })).cookie;
  const phone = await login(ANN, IPHONE);
  const bob = (await send('POST', '/api/auth/register', { body: BOB })).cookie;

  await t.test('lists the sign-ins of the account, and which one is asking', async () => {
    const rows = await listed(laptop);
    assert.deepEqual(rows.map((r) => [r.device, r.current]).sort(), [['Chrome on Windows', true], ['Safari on iPhone', false]]);
    assert.deepEqual(Object.keys(rows[0]).sort(), ['createdAt', 'current', 'device', 'id', 'lastSeenAt'], 'no address and no browser string');
    assert.equal((await send('GET', '/api/auth/sessions')).status, 401);
    const me = (await send('GET', '/api/auth/me', { cookie: laptop })).body.data;
    assert.equal(Object.keys(me).some((key) => /session/i.test(key)), false);
  });

  await t.test('one can be ended, only by its owner, and the others carry on', async () => {
    const { id } = (await listed(laptop)).find((r) => !r.current);
    assert.equal((await send('DELETE', `/api/auth/sessions/${id}`, { cookie: bob })).status, 404);
    assert.equal(await signedIn(phone), true);
    assert.equal((await send('DELETE', `/api/auth/sessions/${id}`, { cookie: laptop })).status, 200);
    assert.equal((await send('DELETE', `/api/auth/sessions/${id}`, { cookie: laptop })).status, 404);
    assert.equal(await signedIn(phone), false);
    assert.equal(await signedIn(laptop), true);
    const draw = await send('POST', '/api/readings', { cookie: phone, body: { type: 'tarot' } });
    assert.equal((await api.database.one('SELECT user_id FROM readings WHERE id=$1', [draw.body.data.id])).user_id, null, 'an ended sign-in is a visitor');
  });

  await t.test('signing out ends that sign-in for good', async () => {
    const other = await login(ANN, IPHONE);
    assert.equal((await send('POST', '/api/auth/logout', { cookie: other })).status, 200);
    assert.equal(await signedIn(other), false, 'a copy of the cookie is worth nothing');
    assert.equal((await listed(laptop)).length, 1);
    assert.equal((await send('POST', '/api/auth/logout')).status, 200, 'nobody signed in');
  });

  await t.test('using it moves the day it was last used, at most once an hour', async () => {
    const long = new Date(Date.now() - 5 * 3600e3).toISOString();
    await api.database.run('UPDATE user_sessions SET last_seen_at=$1', [long]);
    await send('GET', '/api/notifications', { cookie: laptop });
    const [first] = await listed(laptop);
    assert.ok(first.lastSeenAt > long);
    await send('GET', '/api/notifications', { cookie: laptop });
    assert.equal((await listed(laptop))[0].lastSeenAt, first.lastSeenAt);
  });

  await t.test('a sign-in from before the list keeps working and is not listed', async () => {
    const claims = jwt.decode(laptop.split('=')[1]);
    const old = `tarawing_user=${jwt.sign({ kind: 'user', id: claims.id, ver: claims.ver }, JWT_SECRET, { expiresIn: '1d' })}`;
    assert.equal(await signedIn(old), true);
    assert.equal((await listed(old)).some((r) => r.current), false);
  });

  await t.test('a new password leaves only the browser that changed it', async () => {
    const other = await login(ANN, IPHONE);
    const changed = await send('POST', '/api/auth/change-password', { cookie: laptop, body: { currentPassword: ANN.password, newPassword: 'ann-password-2' } });
    assert.equal(await signedIn(other), false);
    assert.deepEqual((await listed(changed.cookie)).map((r) => [r.device, r.current]), [['Chrome on Windows', true]]);
    await send('POST', '/api/auth/logout-everywhere', { cookie: changed.cookie });
    const again = await login({ ...ANN, password: 'ann-password-2' });
    assert.equal((await listed(again)).length, 1);

    const { body } = await send('GET', '/api/auth/export', { cookie: again });
    assert.deepEqual(body.data.signIns.map((s) => s.device), ['Chrome on Windows']);
    // An account with a payment is stripped and kept, not deleted.
    const { id: userId } = await api.database.one('SELECT id FROM users WHERE email=$1', [ANN.email]);
    const at = new Date().toISOString();
    await api.database.run(
      `INSERT INTO orders (id,user_id,product_code,amount_cents,status,paid_at,created_at,updated_at)
       VALUES ('ord_devices',$1,'membership_vip_monthly',1900,'refunded',$2,$2,$2)`, [userId, at],
    );
    await send('POST', '/api/auth/delete-account', { cookie: again, body: { currentPassword: 'ann-password-2' } });
    const { c } = await api.database.one("SELECT COUNT(*)::int AS c FROM user_sessions s JOIN users u ON u.id=s.user_id WHERE u.email<>$1", [BOB.email]);
    assert.equal(c, 0, 'they go with the account');
  });

  await t.test('sign-ins that ran out are not listed', async () => {
    await api.database.run('UPDATE user_sessions SET created_at=$1', [new Date(Date.now() - 31 * 24 * 3600e3).toISOString()]);
    assert.deepEqual(await listed(bob), []);
  });
});

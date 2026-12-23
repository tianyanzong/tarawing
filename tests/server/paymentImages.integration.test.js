'use strict';
// QR images live in their own table; the settings and the payment page hold only an address.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const test = require('node:test');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');
const { seedSettings } = serverRequire('./db');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const PNG = Buffer.from('iVBORw0KGgo=', 'base64');
const image = (size, seed) => `data:image/png;base64,${Buffer.concat([PNG, Buffer.alloc(size, seed)]).toString('base64')}`;
const method = (id, qrImage) => ({ id, name: id, enabled: true, qrImage, order: 0 });

dbTest('payment QR images', { timeout: 600000 }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  const { call, database } = api;
  const { token } = (await call('POST', '/api/admin/login', { body: SUPER_ADMIN })).body.data;
  const save = (paymentMethods, currentPassword) => call('PUT', '/api/admin/settings', { token, body: { paymentMethods, currentPassword } });
  const stored = async () => (await database.one("SELECT value FROM settings WHERE key='site'")).value.paymentMethods;

  await t.test('a new image is kept apart and served from an address that never changes', async () => {
    const qr = image(100, 1);
    const saved = await save([method('one', qr)], SUPER_ADMIN.password);
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    const address = saved.body.data.settings.paymentMethods[0].qrImage;
    assert.equal(address, `/api/payment-images/${crypto.createHash('sha256').update(qr).digest('hex')}`);
    assert.equal((await stored())[0].qrImage, address);
    assert.equal((await call('GET', '/api/payment-methods')).body.data[0].qrImage, address);

    const served = await call('GET', address);
    assert.equal(served.status, 200);
    assert.equal(served.body.contentType, 'image/png');
    assert.equal(served.body.magic, '\u0089PNG');
    assert.match(served.body.cacheControl, /public.*immutable/);
  });

  await t.test('many full-size images can be saved again without sending them', async () => {
    const limit = 1024 * 1024 - PNG.length;
    let methods = await stored();
    for (const seed of [2, 3, 4, 5]) {
      const result = await save([...methods, method(`m${seed}`, image(limit, seed))], SUPER_ADMIN.password);
      assert.equal(result.status, 200, JSON.stringify(result.body));
      methods = result.body.data.settings.paymentMethods;
    }
    // Nothing changed, so no password is asked for either.
    assert.equal((await save(methods)).status, 200);
    assert.equal(new Set((await stored()).map((entry) => entry.qrImage)).size, 5);
  });

  await t.test('an address that holds no image is refused', async () => {
    const before = await stored();
    const unknown = `/api/payment-images/${'0'.repeat(64)}`;
    assert.equal((await save([method('one', unknown)], SUPER_ADMIN.password)).status, 400);
    assert.equal((await save([method('one', 'https://elsewhere.test/qr.png')], SUPER_ADMIN.password)).status, 400);
    assert.deepEqual(await stored(), before);
    assert.equal((await call('GET', unknown)).status, 404);
    assert.equal((await call('GET', '/api/payment-images/nonsense')).status, 404);
  });

  await t.test('images saved in the settings by an earlier version are moved at start, once', async () => {
    const old = image(50, 9);
    const { value } = await database.one("SELECT value FROM settings WHERE key='site'");
    value.paymentMethods = [method('old', old), { ...method('empty', ''), enabled: false }];
    await database.run("UPDATE settings SET value=$1 WHERE key='site'", [JSON.stringify(value)]);
    await seedSettings(database);
    const moved = await stored();
    assert.match(moved[0].qrImage, /^\/api\/payment-images\/[0-9a-f]{64}$/);
    assert.equal(moved[1].qrImage, '');
    assert.equal((await call('GET', moved[0].qrImage)).body.magic, '\u0089PNG');
    await seedSettings(database);
    assert.deepEqual(await stored(), moved);
  });

  await t.test('looking a reading or a customer up in orders and consultations uses an index', async () => {
    const defs = (await database.all('SELECT indexdef FROM pg_indexes WHERE schemaname=current_schema()')).map((row) => row.indexdef);
    for (const wanted of [/ON \S*orders .*\(reading_id\)/, /ON \S*consultations .*\(user_id, created_at DESC\)/, /ON \S*consultations .*\(order_id\)/, /ON \S*consultations .*\(status, created_at DESC\)/]) {
      assert.ok(defs.some((def) => wanted.test(def)), String(wanted));
    }
  });
});

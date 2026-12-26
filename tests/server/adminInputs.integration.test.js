'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
// Bad input gets a 4xx with a reason, never a 500 or a false success.
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');

const connectionString = process.env.TEST_DATABASE_URL;
const inputTest = connectionString ? test : test.skip;

inputTest('refused input', { timeout: 600000 }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());

  async function expect(status, method, route, options) {
    const response = await api.call(method, route, options);
    assert.equal(response.status, status, `${method} ${route}: ${JSON.stringify(response.body)}`);
    return response.body.data ?? response.body;
  }

  const root = (await expect(200, 'POST', '/api/admin/login', { body: SUPER_ADMIN })).token;
  const article = (slug) => ({ title: 'A title', slug, category: 'tarot', body: 'Text' });
  const register = (email, address) => api.call('POST', '/api/auth/register', {
    body: { name: 'Nia', email, password: 'nia-password' },
    headers: { 'X-Forwarded-For': address },
  });

  await t.test('a taken article slug is a conflict, on create and on update', async () => {
    await expect(201, 'POST', '/api/admin/articles', { token: root, body: article('first') });
    const second = await expect(201, 'POST', '/api/admin/articles', { token: root, body: article('second') });
    const created = await expect(409, 'POST', '/api/admin/articles', { token: root, body: article('first') });
    assert.match(created.error, /slug/i);
    await expect(409, 'POST', '/api/admin/articles', { token: root, body: { ...article('first'), id: second.id } });
  });

  await t.test('two registrations with one email at once: one account, one conflict', async () => {
    for (let round = 0; round < 3; round += 1) {
      const email = `same-${round}@example.test`;
      const responses = await Promise.all([register(email, `203.0.113.${round}`), register(email, `198.51.100.${round}`)]);
      assert.deepEqual(responses.map((r) => r.status).sort(), [201, 409], JSON.stringify(responses.map((r) => r.body)));
    }
  });

  await t.test('a NUL character is refused wherever it arrives', async () => {
    await expect(400, 'POST', '/api/readings', { body: { type: 'tarot', question: 'a\u0000b' } });
    await expect(400, 'POST', '/api/admin/admins', {
      token: root, body: { username: 'bad\u0000name', password: 'long-enough-password' },
    });
    await expect(400, 'POST', '/api/admin/settings/smtp/test', { token: root, body: { to: 'a@b.test', ['x\u0000']: 1 } });
    await expect(400, 'GET', '/api/library/a%00b');
    await expect(400, 'GET', '/api/admin/users?q=%00', { token: root });
  });

  await t.test('unknown ids are not found', async () => {
    const missing = [
      ['DELETE', '/api/admin/articles/art_missing'],
      ['DELETE', '/api/admin/faq/faq_missing'],
      ['DELETE', '/api/admin/users/usr_missing'],
      ['DELETE', '/api/admin/admins/adm_missing', { currentPassword: SUPER_ADMIN.password }],
      ['POST', '/api/admin/admins/adm_missing/reset-2fa', { currentPassword: SUPER_ADMIN.password }],
      ['DELETE', '/api/admin/orders/ord_missing'],
      ['POST', '/api/admin/orders/ord_missing/restore'],
      ['POST', '/api/admin/users/usr_missing/role', { role: 'normal' }],
      ['POST', '/api/admin/readings/rd_missing/notes', { notes: 'x' }],
      ['POST', '/api/admin/articles', { ...article('third'), id: 'art_missing' }],
    ];
    for (const [method, route, body] of missing) {
      await expect(404, method, route, { token: root, body });
    }
  });

  await t.test('an address that cannot be decoded is refused', async () => {
    for (const code of ['%zz', '%FF', '%E0%A4%A']) {
      await expect(400, 'GET', `/api/library/${code}`);
      await expect(400, 'GET', `/api/share/${code}`);
    }
  });

  await t.test('values of the wrong shape are refused', async () => {
    const refused = [
      ['/api/admin/users/usr_any/role', { role: 'king' }],
      ['/api/admin/readings/rd_any/notes', { notes: { text: 'x' } }],
      ['/api/admin/readings/rd_any/notes', { notes: 'x'.repeat(10001) }],
      ['/api/admin/faq', { question: 'Q', answer: 'A', sortOrder: 1.5 }],
    ];
    for (const [route, body] of refused) {
      await expect(400, 'POST', route, { token: root, body });
    }
  });
});

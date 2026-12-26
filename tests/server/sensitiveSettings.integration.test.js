'use strict';
// Where payments go, which server sends mail and which address its links carry:
// only a super admin who enters the password again may change these.
const assert = require('node:assert/strict');
const test = require('node:test');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;

const QR = (text) => `data:image/png;base64,${Buffer.from(text).toString('base64')}`;
const METHODS = [{ id: 'qr1', name: 'PayID', enabled: true, qrImage: QR('ours'), order: 0 }];
const SMTP = {
  enabled: false, host: 'mail.example.test', port: 587, secure: false, username: 'u',
  fromName: 'Tarawing', fromEmail: 'hi@example.test', replyTo: '', publicSiteUrl: 'https://ours.example.test',
};
const AI = {
  id: 'ai1', name: 'AI', adapter: 'openai_compatible', model: 'm', baseUrl: 'https://ai.example.test/v1', enabled: true, order: 0, apiKey: 'first-key',
};
const AT = '2026-12-01T00:00:00.000Z';
const RESET_EMAIL = {
  id: 'eml1', name: 'Reset', kind: 'password_reset', status: 'enabled', subject: 'Reset your password',
  body: 'Open {{action_url}}', createdAt: AT, updatedAt: AT,
};
const ai = (...endpoints) => ({ aiMechanism: { autoGenerateOnPayment: false, endpoints } });

dbTest('settings that move money or mail', { timeout: 300000 }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  const { call, database } = api;
  const login = async (body) => (await call('POST', '/api/admin/login', { body })).body.data.token;
  const root = await login(SUPER_ADMIN);
  const made = await call('POST', '/api/admin/admins', {
    token: root, body: {
      username: 'editor', password: 'editor-password-1', role: 'admin', permissions: ['settings'], currentPassword: SUPER_ADMIN.password,
    },
  });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  const editor = await login({ username: 'editor', password: 'editor-password-1' });
  const save = (token, body) => call('PUT', '/api/admin/settings', { token, body });
  const stored = async () => (await database.one("SELECT value FROM settings WHERE key='site'")).value;
  const audits = () => database.all("SELECT * FROM audit_logs WHERE action='settings.sensitive_change' ORDER BY created_at");
  const currentPassword = SUPER_ADMIN.password;
  // The seeded templates stay: one that is in use cannot be removed.
  const seeded = (await stored()).emailTemplates.map((template) => ({ ...template, status: 'disabled' }));
  const inUse = (await stored()).emailTemplates;
  const emails = (patch) => ({
    emailTemplates: [...inUse.filter((template) => template.kind !== 'password_reset'),
      ...seeded.filter((template) => template.kind === 'password_reset'), { ...RESET_EMAIL, ...patch }],
  });

  await t.test('a super admin sets them by entering the password', async () => {
    const saved = await save(root, {
      paymentMethods: METHODS, smtp: SMTP, adminNotifyEmail: 'owner@example.test', ...ai(AI), ...emails(), currentPassword,
    });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    const value = await stored();
    assert.match(value.paymentMethods[0].qrImage, /^\/api\/payment-images\/[0-9a-f]{64}$/);
    assert.equal(value.smtp.publicSiteUrl, 'https://ours.example.test');
    assert.ok(!JSON.stringify(value).includes(currentPassword), 'the password is not stored');
    assert.equal(value.currentPassword, undefined);
  });

  const changes = {
    'a payment QR image': { paymentMethods: [{ ...METHODS[0], qrImage: QR('theirs') }] },
    'another payment method': { paymentMethods: [...METHODS, { ...METHODS[0], id: 'qr2', name: 'Other' }] },
    'the site address in emails': { smtp: { ...SMTP, publicSiteUrl: 'https://theirs.example.test' } },
    'the mail server': { smtp: { ...SMTP, host: 'theirs.example.test' } },
    'where AI requests go': ai({ ...AI, baseUrl: 'https://theirs.example.test/v1', apiKey: 'theirs' }),
    'the AI key': ai({ ...AI, apiKey: 'replacement' }),
    'the AI providers by adding one': ai({ ...AI, apiKey: '' }, { ...AI, id: 'ai2' }),
    'the address that is warned': { adminNotifyEmail: 'theirs@example.test' },
    'the link in the password email': emails({ body: 'Open https://theirs.example.test/?u={{action_url}}' }),
    'the subject of an email': emails({ subject: 'Act now' }),
    'which email is sent': { emailTemplates: inUse },
    'the mail password': { smtp: { ...SMTP, password: 'replacement' } },
  };
  // Every wrong password below counts towards the limit that the last test looks at.
  // The right password starts the count again.
  const forgetGuesses = async () => assert.equal(
    (await call('DELETE', '/api/admin/admins/adm_missing', { token: root, body: { currentPassword } })).status, 404,
  );
  for (const [what, body] of Object.entries(changes)) {
    await t.test(`an admin with the settings permission cannot change ${what}`, async () => {
      const before = JSON.stringify(await stored());
      const refused = await save(editor, { ...body, currentPassword: 'editor-password-1' });
      assert.equal(refused.status, 403, JSON.stringify(refused.body));
      assert.match(refused.body.error, /super admin/i);
      assert.equal(JSON.stringify(await stored()), before);
    });
    await t.test(`a super admin is asked for the password before changing ${what}`, async () => {
      await forgetGuesses();
      const before = JSON.stringify(await stored());
      for (const extra of [{}, { currentPassword: 'not-the-password' }]) {
        const refused = await save(root, { ...body, ...extra });
        assert.equal(refused.status, 400, JSON.stringify(refused.body));
        assert.equal(refused.body.details.code, 'PASSWORD_REQUIRED');
      }
      assert.equal(JSON.stringify(await stored()), before);
    });
  }

  await t.test('the rest of the page still saves without them, even when they are sent back unchanged', async () => {
    const shown = (await call('GET', '/api/admin/settings', { token: editor })).body.data;
    const saved = await save(editor, { ...shown, tagline: 'A new line' });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    assert.equal((await stored()).tagline, 'A new line');
  });

  await t.test('drafting on payment is still switched without the password', async () => {
    const saved = await save(editor, { aiMechanism: { autoGenerateOnPayment: true, endpoints: [{ ...AI, apiKey: '' }] } });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    assert.equal((await stored()).aiMechanism.autoGenerateOnPayment, true);
  });

  await t.test('the record names the AI address and the warned address, never the key', async () => {
    const body = { adminNotifyEmail: 'second@example.test', ...ai({ ...AI, baseUrl: 'https://ai2.example.test/v1', apiKey: 'very-secret-key' }) };
    assert.equal((await save(root, { ...body, currentPassword })).status, 200);
    const text = JSON.stringify((await audits()).at(-1));
    for (const part of ['https://ai.example.test/v1', 'https://ai2.example.test/v1', 'owner@example.test', 'second@example.test']) {
      assert.ok(text.includes(part), part);
    }
    assert.ok(!text.includes('very-secret-key') && !text.includes('enc:v1'));
  });

  await t.test('the record names old and new address and marks the QR image, without the image itself', async () => {
    const earlier = (await audits()).length;
    const body = { paymentMethods: [{ ...METHODS[0], qrImage: QR('new one') }], smtp: { ...SMTP, publicSiteUrl: 'https://new.example.test' } };
    assert.equal((await save(root, { ...body, currentPassword })).status, 200);
    const rows = await audits();
    assert.equal(rows.length, earlier + 1);
    const text = JSON.stringify(rows.at(-1));
    assert.match(text, /https:\/\/ours\.example\.test/);
    assert.match(text, /https:\/\/new\.example\.test/);
    const meta = typeof rows.at(-1).meta === 'string' ? JSON.parse(rows.at(-1).meta) : rows.at(-1).meta;
    assert.match(meta.after.paymentMethods[0].qrHash, /^[0-9a-f]{64}$/);
    assert.notEqual(meta.after.paymentMethods[0].qrHash, meta.before.paymentMethods[0].qrHash);
    assert.ok(!text.includes(QR('new one')));
  });

  await t.test('the record shows which email changed, by a hash of its text', async () => {
    const body = 'Open {{action_url}} soon';
    assert.equal((await save(root, { ...emails({ body }), currentPassword })).status, 200);
    const { meta } = (await audits()).at(-1);
    const { before, after } = typeof meta === 'string' ? JSON.parse(meta) : meta;
    const hashOf = (view) => view.emailTemplates.find((template) => template.id === 'eml1').bodyHash;
    assert.match(hashOf(after), /^[0-9a-f]{64}$/);
    assert.notEqual(hashOf(after), hashOf(before));
    assert.ok(!JSON.stringify(after).includes(body));
  });

  await t.test('adding or removing an admin takes the password of the one who does it', async () => {
    await forgetGuesses();
    const admins = async () => (await database.all('SELECT id, username FROM admins ORDER BY username'));
    const before = await admins();
    const editorId = before.find((admin) => admin.username === 'editor').id;
    const added = { username: 'another', password: 'another-password-1', role: 'super', permissions: [] };
    for (const extra of [{}, { currentPassword: 'not-the-password' }]) {
      for (const [method, route, body] of [
        ['POST', '/api/admin/admins', { ...added, ...extra }], ['DELETE', `/api/admin/admins/${editorId}`, extra],
      ]) {
        const refused = await call(method, route, { token: root, body });
        assert.equal(refused.status, 400, `${method} ${JSON.stringify(refused.body)}`);
        assert.equal(refused.body.details.code, 'PASSWORD_REQUIRED');
      }
    }
    assert.deepEqual(await admins(), before);
  });

  await t.test('guessing the password this way is limited', async () => {
    const statuses = [];
    for (let i = 0; i < 12; i += 1) {
      statuses.push((await save(root, { smtp: { ...SMTP, host: 'x.example.test' }, currentPassword: `guess-${i}` })).status);
    }
    assert.equal(statuses.at(-1), 429, statuses.join(' '));
  });
});

'use strict';
// Anonymous visitors can write to the database, so what they can write is bounded.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');

const connectionString = process.env.TEST_DATABASE_URL;
const limitTest = connectionString ? test : test.skip;

// The server trusts one proxy, so this header stands for the visitor's address.
const from = (ip) => ({ 'X-Forwarded-For': ip });

limitTest('anonymous writes are limited in number and size', { timeout: 300000 }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  const { call, database } = api;
  const count = async (table) => Number((await database.one(`SELECT count(*) AS n FROM ${table}`)).n);
  const draw = (ip, body = { type: 'tarot' }) => call('POST', '/api/readings', { body, headers: from(ip) });
  let asker;
  const ask = (ip) => call('POST', '/api/consultations', {
    token: asker, body: { question: 'What should I focus on?' }, headers: from(ip),
  });

  await t.test('one address can draw 30 times in ten minutes', async () => {
    for (let i = 0; i < 30; i += 1) assert.equal((await draw('203.0.113.1')).status, 201, `draw ${i + 1}`);
    const stored = await count('readings');
    const refused = await draw('203.0.113.1');
    assert.equal(refused.status, 429);
    assert.match(refused.body.error, /try again/i);
    assert.equal(await count('readings'), stored);
    assert.equal((await draw('203.0.113.2')).status, 201, 'another address is not affected');
  });

  await t.test('one address, and one account, can send 5 questions an hour', async () => {
    const admin = await call('POST', '/api/admin/login', { body: { ...SUPER_ADMIN }, headers: from('203.0.113.9') });
    await call('PUT', '/api/admin/features', { token: admin.body.data.token, body: { consultationsEnabled: true } });
    const account = await call('POST', '/api/auth/register', {
      body: { name: 'Asker', email: 'asker@example.test', password: 'long-enough-password' }, headers: from('203.0.113.9'),
    });
    asker = account.body.data.token;
    const second = await call('POST', '/api/auth/register', {
      body: { name: 'Other', email: 'other@example.test', password: 'long-enough-password' }, headers: from('203.0.113.9'),
    });
    const before = await count('consultations');
    for (let i = 0; i < 5; i += 1) assert.equal((await ask('203.0.113.3')).status, 201, `question ${i + 1}`);
    assert.equal((await ask('203.0.113.3')).status, 429);
    assert.equal(await count('consultations'), before + 5);
    assert.equal((await ask('203.0.113.4')).status, 429, 'the account is counted at another address too');
    asker = second.body.data.token;
    assert.equal((await ask('203.0.113.4')).status, 201, 'another account elsewhere is not affected');
  });

  await t.test('a birth place is at most 200 characters', async () => {
    const chart = (birthPlace) => ({ type: 'astrology_natal', birthDate: '1992-02-20', birthPlace });
    assert.equal((await draw('203.0.113.5', chart('x'.repeat(200)))).status, 201);
    assert.equal((await draw('203.0.113.5', chart('x'.repeat(201)))).status, 400);
  });

  await t.test('public routes refuse a body over 100 KB', async () => {
    const big = await draw('203.0.113.6', { type: 'tarot', padding: 'x'.repeat(120_000) });
    assert.equal(big.status, 413);
  });

  await t.test('broken JSON is the sender\'s error, not the server\'s', async () => {
    const response = await call('POST', '/api/readings', { rawBody: '{"type":', headers: from('203.0.113.7') });
    assert.equal(response.status, 400);
  });

  await t.test('admin settings still take a payment QR image', async () => {
    const login = await call('POST', '/api/admin/login', { body: { ...SUPER_ADMIN }, headers: from('203.0.113.8') });
    const qrImage = `data:image/png;base64,${'A'.repeat(400_000)}`;
    const saved = await call('PUT', '/api/admin/settings', {
      token: login.body.data.token,
      body: { currentPassword: SUPER_ADMIN.password, paymentMethods: [{ id: 'qr', name: 'QR', enabled: true, qrImage, order: 0 }] },
    });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
  });
});

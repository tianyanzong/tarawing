'use strict';
// What is free for a new account (the trial, the first days of detailed reports)
// waits for a confirmed email address, wherever the site is able to send one.
const assert = require('node:assert/strict');
const test = require('node:test');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const SMTP = {
  enabled: true, host: '127.0.0.1', port: 1, secure: false, username: '', password: 'secret',
  fromName: 'Tarawing', fromEmail: 'from@example.test', replyTo: '', publicSiteUrl: 'https://example.test',
};

dbTest('free offers and a confirmed email', { timeout: 300000 }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  const { call, database } = api;
  async function expect(status, method, route, options) {
    const response = await call(method, route, options);
    assert.equal(response.status, status, `${method} ${route}: ${JSON.stringify(response.body)}`);
    return response.body.data ?? response.body;
  }
  const register = async (name) => {
    const made = await expect(201, 'POST', '/api/auth/register', { body: { name, email: `${name}@example.test`, password: 'long-enough-password' } });
    const reading = await expect(201, 'POST', '/api/readings', { token: made.token, body: { type: 'holy_triangle' } });
    return { token: made.token, id: made.user.id, reading: reading.id };
  };

  await t.test('while the site cannot send email, nobody is asked to confirm one', async () => {
    const user = await register('early');
    assert.equal((await expect(200, 'GET', '/api/membership', { token: user.token })).trialNeedsEmail, false);
    const view = await expect(200, 'GET', `/api/readings/${user.reading}`, { token: user.token });
    assert.equal(view.pricing.detailFree, true);
    assert.equal(view.pricing.detailNeedsEmail, false);
    await expect(200, 'POST', '/api/membership/trial', { token: user.token });
    await expect(200, 'POST', `/api/readings/${user.reading}/detail`, { token: user.token });
  });

  const root = (await expect(200, 'POST', '/api/admin/login', { body: SUPER_ADMIN })).token;
  await expect(200, 'PUT', '/api/admin/settings', { token: root, body: { smtp: SMTP, currentPassword: SUPER_ADMIN.password } });

  await t.test('once it can, both offers wait for the confirmation', async () => {
    const user = await register('later');
    assert.equal((await expect(200, 'GET', '/api/membership', { token: user.token })).trialNeedsEmail, true);
    const trial = await expect(403, 'POST', '/api/membership/trial', { token: user.token });
    assert.equal(trial.details.code, 'EMAIL_NOT_VERIFIED');

    const view = await expect(200, 'GET', `/api/readings/${user.reading}`, { token: user.token });
    assert.equal(view.pricing.detailFree, false);
    assert.equal(view.pricing.detailNeedsEmail, true);
    const detail = await expect(403, 'POST', `/api/readings/${user.reading}/detail`, { token: user.token });
    assert.equal(detail.details.code, 'EMAIL_NOT_VERIFIED');
    // Paying stays possible: an address nobody can reach must not block a customer.
    await expect(201, 'POST', '/api/orders', { token: user.token, body: { readingId: user.reading, tier: 'detail' } });

    await database.run('UPDATE users SET email_verified_at=$1 WHERE id=$2', [new Date().toISOString(), user.id]);
    const after = await expect(200, 'GET', `/api/readings/${user.reading}`, { token: user.token });
    assert.equal(after.pricing.detailFree, true);
    assert.equal(after.pricing.detailNeedsEmail, false);
    await expect(200, 'POST', '/api/membership/trial', { token: user.token });
    await expect(200, 'POST', `/api/readings/${user.reading}/detail`, { token: user.token });
  });

  await t.test('after the free days the report is bought, with no word about email', async () => {
    const user = await register('old');
    await database.run('UPDATE users SET created_at=$1 WHERE id=$2', ['2025-01-01T00:00:00.000Z', user.id]);
    const view = await expect(200, 'GET', `/api/readings/${user.reading}`, { token: user.token });
    assert.equal(view.pricing.detailNeedsEmail, false);
    await expect(402, 'POST', `/api/readings/${user.reading}/detail`, { token: user.token });
  });
});

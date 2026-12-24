'use strict';
// A slow or broken mail server delays emails, never registrations or payments.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');
const { eventually, fakeSmtp } = require('./support/fakeSmtp');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const PASSWORD = 'quiet-harbour-42';

dbTest('emails wait in the database, not in the request', { timeout: 120000 }, async (t) => {
  const smtp = await fakeSmtp('silent');
  t.after(() => smtp.stop());
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  async function expect(status, method, route, options) {
    const response = await api.call(method, route, options);
    assert.equal(response.status, status, `${method} ${route}: ${JSON.stringify(response.body)}`);
    return response.body.data === undefined ? response.body : response.body.data;
  }
  async function quickly(work, what) {
    const from = Date.now();
    const result = await work();
    // Waiting for this mail server would take 10 seconds; a busy machine may need a few.
    assert.ok(Date.now() - from < 8000, `${what} waited ${Date.now() - from} ms for the mail server`);
    return result;
  }
  const root = (await expect(200, 'POST', '/api/admin/login', { body: SUPER_ADMIN })).token;
  await expect(200, 'PUT', '/api/admin/settings', {
    token: root,
    body: {
      currentPassword: SUPER_ADMIN.password, smtp: smtp.settings,
      paymentMethods: [{ id: 'qr', name: 'QR', enabled: true, qrImage: 'data:image/png;base64,iVBORw0KGgo=', order: 0 }],
    },
  });

  const user = await quickly(() => expect(201, 'POST', '/api/auth/register', {
    body: { name: 'Mai', email: 'mai@example.test', password: PASSWORD },
  }), 'registering');
  assert.equal(user.verificationEmailSent, true);
  const { token } = user;
  await quickly(() => expect(200, 'PUT', '/api/auth/me', { token, body: { email: 'mai2@example.test', currentPassword: PASSWORD } }), 'changing the address');

  const reading = await expect(201, 'POST', '/api/readings', { token, body: { type: 'tarot' } });
  await api.database.run(
    `INSERT INTO orders (id,user_id,reading_id,product_code,amount_cents,status,created_at,updated_at)
     VALUES ('ord_mail_detail',$1,$2,'detail_tarot',100,'detail_tobepaid',$3,$3)`, [user.user.id, reading.id, new Date().toISOString()],
  );
  const verified = await quickly(() => expect(200, 'POST', '/api/admin/orders/ord_mail_detail/verify-payment', { token: root }), 'verifying a payment');
  assert.equal(verified.verified, true);

  // Nothing that signs a person in is stored in the queue.
  const queued = JSON.stringify(await api.database.all('SELECT payload FROM jobs'));
  assert.doesNotMatch(queued, /token/i);

  // The server recovers: what was waiting is sent, and leaves no copy.
  smtp.state.mode = 'accept';
  await eventually(async () => {
    await api.database.run("UPDATE jobs SET run_at=$1 WHERE kind='email' AND status='queued'", [new Date().toISOString()]);
    return (await api.database.one("SELECT COUNT(*)::int AS c FROM jobs WHERE kind='email'")).c === 0;
  }, 'every email was sent', 60000);
  const all = smtp.messages.join('\n').replace(/=\n/g, '');
  assert.match(all, /verify-email\?token/);
  assert.match(all, /Detailed report/i);
  assert.ok(smtp.messages.every((message) => !/To: mai@example\.test/.test(message)), 'nothing goes to an address no longer used');

  // Deleting the account takes its waiting emails along.
  smtp.state.mode = 'refuse';
  await expect(200, 'POST', '/api/auth/resend-verification', { body: { email: 'mai2@example.test' } });
  const waiting = () => api.database.one('SELECT COUNT(*)::int AS c FROM jobs WHERE user_id=$1', [user.user.id]);
  await eventually(async () => (await waiting()).c === 1, 'an email is waiting');
  await expect(200, 'POST', '/api/auth/delete-account', { token, body: { currentPassword: PASSWORD } });
  assert.equal((await waiting()).c, 0);
});

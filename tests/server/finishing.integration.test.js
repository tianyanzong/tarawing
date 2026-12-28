'use strict';
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const assert = require('node:assert/strict');
const test = require('node:test');
const { startApiServer, SUPER_ADMIN } = require('./support/apiServer');

const connectionString = process.env.TEST_DATABASE_URL;
const skip = !connectionString && 'TEST_DATABASE_URL is not set';
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('claims, order answers and retention', { skip }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  const { call, database } = api;
  const register = async (name) => {
    const { body } = await call('POST', '/api/auth/register', { body: { name, email: `${name}@example.test`, password: 'claims-password' } });
    return { token: body.data.token, id: body.data.user.id };
  };
  const [ann, ben] = [await register('ann'), await register('ben')];
  const draw = async () => (await call('POST', '/api/readings', { body: { type: 'tarot', question: 'Whose is this?' } })).body.data.id;

  /** Holds the row, so both requests have looked at it before either can take it. */
  async function together(readingId, requests) {
    await database.run('BEGIN');
    await database.one('SELECT id FROM readings WHERE id=$1 FOR UPDATE', [readingId]);
    const answers = requests.map((send) => send());
    await wait(600);
    await database.run('COMMIT');
    return Promise.all(answers);
  }

  await t.test('two accounts that take the same visitor reading: one gets it', async () => {
    const reading = await draw();
    const save = (who) => () => call('PUT', `/api/readings/${reading}/outcome`, { token: who.token, body: { note: 'mine' } });
    const statuses = (await together(reading, [save(ann), save(ben)])).map((r) => r.status).sort();
    assert.deepEqual(statuses, [200, 404]);
  });

  await t.test('and so with the free report', async () => {
    const reading = await draw();
    const open = (who) => () => call('POST', `/api/readings/${reading}/simple-report`, { token: who.token });
    const saved = (await together(reading, [open(ann), open(ben)])).map((r) => r.body.data.saved);
    assert.deepEqual(saved.sort(), [false, true]);
  });

  await t.test('a customer never receives Stripe numbers or internal columns', async () => {
    const at = new Date().toISOString();
    await database.run(
      `INSERT INTO orders (id,user_id,product_code,amount_cents,currency,channel,status,created_at,updated_at,
         stripe_session_id,stripe_payment_intent,stripe_subscription_id,stripe_invoice_id,livemode)
       VALUES ('ord_secret',$1,'membership_vip_monthly',999,'USD','stripe','pending',$2,$2,'cs_1','pi_1','sub_1','in_1',false)`,
      [ann.id, at],
    );
    const one = (await call('GET', '/api/orders/ord_secret', { token: ann.token })).body.data;
    const [listed] = (await call('GET', '/api/orders', { token: ann.token })).body.data.items;
    const reused = (await call('POST', '/api/membership/orders', { token: ann.token, body: { level: 'vip', period: 'monthly' } })).body.data;
    for (const order of [one, listed, reused]) {
      assert.equal(order.id, 'ord_secret');
      assert.equal(order.productCode, 'membership_vip_monthly');
      assert.deepEqual(Object.keys(order).filter((key) => /stripe|livemode|deleted|userId/i.test(key)), []);
    }
  });

  await t.test('old records are removed, and money records stay', async () => {
    const day = (days) => new Date(Date.now() - days * 86400e3).toISOString();
    const audit = (id, action, days) => database.run(
      'INSERT INTO audit_logs (id,action,meta,created_at) VALUES ($1,$2,\'{}\',$3)', [id, action, day(days)],
    );
    await audit('log_old', 'user.contact', 800);
    await audit('log_new', 'user.contact', 700);
    await audit('log_payment', 'payment.refund', 3000);
    await audit('log_order', 'order.remove', 3000);
    await audit('log_methods', 'settings.sensitive_change', 3000);
    await audit('log_member', 'membership.grant', 3000);
    const note = (id, read, days) => database.run(
      "INSERT INTO notifications (id,user_id,type,message,is_read,created_at) VALUES ($1,$2,'payment','x',$3,$4)", [id, ann.id, read, day(days)],
    );
    await note('ntf_read_old', true, 200); await note('ntf_unread', false, 200);
    await note('ntf_read_new', true, 100); await note('ntf_unread_old', false, 400);
    const event = (id, days) => database.run('INSERT INTO stripe_events (id,type,received_at) VALUES ($1,\'x\',$2)', [id, day(days)]);
    await event('evt_old', 100); await event('evt_new', 80);
    const link = (id, days) => database.run(
      "INSERT INTO auth_tokens (id,user_id,token_hash,purpose,expires_at,created_at) VALUES ($1,$2,$1,'password_reset',$3,$3)", [id, ann.id, day(days)],
    );
    await link('tok_old', 8); await link('tok_new', 1);

    const signIn = (id, days) => database.run(
      "INSERT INTO user_sessions (id,user_id,token_version,device,created_at,last_seen_at) VALUES ($1,$2,0,'x',$3,$3)", [id, ann.id, day(days)],
    );
    await signIn('ses_old', 31); await signIn('ses_new', 29);

    const { purgeRecords } = serverRequire('./services/retentionService');
    await purgeRecords(database);

    const ids = async (table, like) => (await database.all(`SELECT id FROM ${table} WHERE id LIKE $1 ORDER BY id`, [like])).map((row) => row.id);
    for (const kept of ['log_new', 'log_payment', 'log_order', 'log_methods', 'log_member']) {
      assert.ok((await ids('audit_logs', 'log\\_%')).includes(kept), kept);
    }
    assert.ok(!(await ids('audit_logs', 'log\\_%')).includes('log_old'));
    assert.deepEqual(await ids('notifications', 'ntf\\_read%'), ['ntf_read_new']);
    assert.deepEqual(await ids('notifications', 'ntf\\_unread%'), ['ntf_unread']);
    assert.deepEqual(await ids('stripe_events', 'evt%'), ['evt_new']);
    assert.deepEqual((await ids('user_sessions', 'ses\\_%')).filter((id) => ['ses_old', 'ses_new'].includes(id)), ['ses_new']);
    assert.deepEqual((await ids('auth_tokens', 'tok\\_%')).filter((id) => ['tok_old', 'tok_new'].includes(id)), ['tok_new']);
  });

  await t.test('the overview asks the database for little at a time', async () => {
    const overview = serverRequire('./services/adminOverviewService');
    const { db } = serverRequire('./db');
    let [now, most, all] = [0, 0, 0];
    const count = (real) => async (sql, params) => {
      now += 1; all += 1; most = Math.max(most, now);
      try { await wait(5); return await real(sql, params); } finally { now -= 1; }
    };
    t.mock.method(db, 'one', count(database.one));
    t.mock.method(db, 'all', count(database.all));
    const [first, second] = await Promise.all([overview.getStats(), overview.getStats()]);
    assert.deepEqual(first, second);
    assert.ok(all <= 13, `${all} questions for two people at once`);
    assert.ok(most <= 3, `${most} at the same time`);
    const viaApi = await call('GET', '/api/admin/stats', { token: (await call('POST', '/api/admin/login', { body: SUPER_ADMIN })).body.data.token });
    assert.equal(viaApi.body.data.totalUsers, first.totalUsers);
  });
});

// Windows has no SIGTERM to handle: there the process is simply ended.
test('told to stop, the server finishes and leaves by itself', { skip: skip || (process.platform === 'win32' && 'no signals on Windows') }, async () => {
  const api = await startApiServer(connectionString);
  assert.equal((await api.call('GET', '/api/health')).status, 200);
  assert.equal(await api.stop(), 0);
});

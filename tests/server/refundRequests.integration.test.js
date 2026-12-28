'use strict';
// A customer asks for a refund; a person decides. Nothing here moves money by itself.
const { serverRequire, useServiceDatabase } = require('./support/serviceDatabase');
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { eventually } = require('./support/fakeSmtp');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days) => new Date(Date.now() - days * DAY).toISOString();
const refusedWith = (status, message) => (err) => {
  assert.equal(err.status, status, err.stack);
  if (message) assert.match(err.message, message);
  return true;
};

dbTest('refund requests', { timeout: 120000 }, async (t) => {
  const { db, id, now, addUser } = await useServiceDatabase(t, connectionString);
  const requests = serverRequire('./services/refundRequestService');
  const orders = serverRequire('./services/orderService');
  const payments = serverRequire('./services/paymentVerificationService');
  const deep = serverRequire('./services/deepInsightsService');
  const consultations = serverRequire('./services/consultationService');
  const accountData = serverRequire('./services/accountDataService');
  const retention = serverRequire('./services/retentionService');
  const { hashPassword } = serverRequire('./utils/passwords');
  t.after(() => serverRequire('./utils/passwords').closePasswordWorkers());

  const smtp = { enabled: true, host: 'smtp.example.test', port: 587, fromEmail: 'a@example.test', publicSiteUrl: 'https://example.test' };
  await db.run(
    `INSERT INTO settings (key,value,updated_at) VALUES ('site',$1,$2) ON CONFLICT (key) DO UPDATE SET value=$1`,
    [JSON.stringify({ smtp, adminNotifyEmail: 'owner@example.test' }), now()],
  );
  const admin = { id: 'adm_1', username: 'helper', isSuper: false };
  const ann = await addUser('Ann');
  const bob = await addUser('Bob');

  async function addOrder({ userId = ann, product = 'membership_advanced_monthly', status = 'paid', cents = 899, days = 1, readingId = null } = {}) {
    const orderId = id('ord');
    await db.run(
      `INSERT INTO orders (id,user_id,reading_id,product_code,amount_cents,status,paid_at,created_at,updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$7,$7)`,
      [orderId, userId, readingId, product, cents, status, daysAgo(days)],
    );
    return orderId;
  }
  async function addReading(userId = ann, report = null) {
    const readingId = id('rd');
    await db.run(
      `INSERT INTO readings (id,user_id,type,question,status,input_data,result_basic,deep_insights_report,created_at,updated_at)
       VALUES ($1,$2,'tarot','Q','new','{}','{"cards":[]}',$3,$4,$4)`, [readingId, userId, report, daysAgo(20)],
    );
    return readingId;
  }
  const rows = (orderId) => db.all('SELECT * FROM refund_requests WHERE order_id=$1 ORDER BY created_at,id', [orderId]);
  const orderStatus = async (orderId) => (await db.one('SELECT status FROM orders WHERE id=$1', [orderId])).status;
  const listed = async (userId, orderId) => (await orders.listOrders(userId, { limit: 100, cursor: null })).items.find((o) => o.id === orderId);

  await t.test('asking keeps the order paid and shows on both lists', async () => {
    const orderId = await addOrder();
    const { request, support } = await requests.requestRefund(orderId, ann, { reason: 'Bought by mistake' });
    assert.equal(request.status, 'open');
    assert.equal(support, null);
    assert.equal(await orderStatus(orderId), 'paid');
    assert.equal((await listed(ann, orderId)).refund_request.status, 'open');
    const waiting = await payments.listOrdersForAdmin({ status: 'refund_requested', limit: 50 });
    const [shown] = waiting.items.filter((o) => o.id === orderId);
    assert.equal(shown.refund_request.reason, 'Bought by mistake');
    assert.equal(shown.refund_request.hint_status, 'yes');
    const notice = await eventually(() => db.one("SELECT payload FROM jobs WHERE payload->>'type'='admin' LIMIT 1"), 'the email was queued');
    assert.match(notice.payload.subject, /refund/i);
    assert.doesNotMatch(JSON.stringify(notice.payload), /mistake/, 'the reason stays out of the email');
  });

  await t.test('only a paid order of your own that cost something, and is still listed', async () => {
    const paid = await addOrder();
    await assert.rejects(requests.requestRefund(paid, bob, {}), refusedWith(404));
    await assert.rejects(requests.requestRefund('ord_missing', ann, {}), refusedWith(404));
    for (const status of ['pending', 'failed', 'refunded', 'cancelled', 'membership_tobepaid']) {
      const orderId = await addOrder({ status, product: 'consultation' });
      await assert.rejects(requests.requestRefund(orderId, ann, {}), refusedWith(400));
    }
    await assert.rejects(requests.requestRefund(await addOrder({ cents: 0 }), ann, {}), refusedWith(400));
    await db.run('UPDATE orders SET deleted=true WHERE id=$1', [paid]);
    await assert.rejects(requests.requestRefund(paid, ann, {}), refusedWith(404));
  });

  await t.test('an order outside the rule can be asked about, and what applied then is kept', async () => {
    const late = await addOrder({ days: 9 });
    assert.equal((await orders.getOrder(late, ann)).refund_hint.status, 'no');
    assert.equal((await requests.requestRefund(late, ann, {})).request.hint_status, 'no');

    const cat = await addUser('Cat');
    const intime = await addOrder({ days: 6, userId: cat });
    await requests.requestRefund(intime, cat, {});
    await db.run('UPDATE orders SET paid_at=$1 WHERE id=$2', [daysAgo(30), intime]);
    const { items } = await payments.listOrdersForAdmin({ status: 'refund_requested', limit: 50 });
    const order = items.find((o) => o.id === intime);
    assert.equal(order.refund_request.hint_status, 'yes', 'as it was when it was asked');
    assert.equal(order.refund_hint.status, 'no', 'as it is now');
  });

  await t.test('a report that was never delivered fits the rule however long ago it was paid', async () => {
    const orderId = await addOrder({ days: 9, product: 'deep_insights_tarot', readingId: await addReading() });
    const { refund_hint: hint } = await orders.getOrder(orderId, ann);
    assert.equal(hint.status, 'yes');
    assert.match(hint.reason, /not delivered/i);
    assert.equal((await requests.requestRefund(orderId, ann, {})).request.hint_status, 'yes');
  });

  await t.test('two requests together make one', async () => {
    const orderId = await addOrder();
    const results = await Promise.allSettled([1, 2, 3].map(() => requests.requestRefund(orderId, ann, {})));
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    for (const r of results.filter((x) => x.status === 'rejected')) refusedWith(409)(r.reason);
    assert.equal((await rows(orderId)).length, 1);
  });

  await t.test('a request can be withdrawn and made again', async () => {
    const orderId = await addOrder();
    await requests.requestRefund(orderId, ann, {});
    await assert.rejects(requests.withdrawRefund(orderId, bob), refusedWith(404));
    await requests.withdrawRefund(orderId, ann);
    await assert.rejects(requests.withdrawRefund(orderId, ann), refusedWith(404));
    assert.equal((await listed(ann, orderId)).refund_request, null);
    await requests.requestRefund(orderId, ann, {});
    assert.deepEqual((await rows(orderId)).map((r) => r.status), ['withdrawn', 'open']);
  });

  await t.test('declining needs a reason, tells the customer and is final', async () => {
    const orderId = await addOrder();
    await requests.requestRefund(orderId, ann, { reason: 'Private words' });
    await requests.declineRefund(orderId, admin, 'The report was already used.');
    await assert.rejects(requests.declineRefund(orderId, admin, 'Again'), refusedWith(409));
    await assert.rejects(requests.withdrawRefund(orderId, ann), refusedWith(404));
    await assert.rejects(requests.requestRefund(orderId, ann, {}), refusedWith(409, /support/));
    const { refund_request: seen } = await listed(ann, orderId);
    assert.equal(seen.status, 'declined');
    assert.equal(seen.reply, 'The report was already used.');
    assert.equal('decided_by' in seen, false, 'who decided is not the customer\'s to know');
    assert.equal(await orderStatus(orderId), 'paid');
    const notice = await db.one('SELECT message FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 1', [ann]);
    assert.match(notice.message, /already used/);
    const log = await db.one('SELECT * FROM audit_logs WHERE target=$1', [orderId]);
    assert.equal(log.admin_id, admin.id);
    assert.doesNotMatch(JSON.stringify(log), /Private words/);
    // The admin may still change their mind.
    await payments.refundPayment(orderId, admin);
    assert.equal(await orderStatus(orderId), 'refunded');
  });

  await t.test('every way of refunding ends the request', async () => {
    const byAdmin = await addOrder();
    await requests.requestRefund(byAdmin, ann, {});
    await payments.refundPayment(byAdmin, admin);
    const [first] = await rows(byAdmin);
    assert.deepEqual([first.status, first.decided_by], ['approved', admin.id]);

    // What Stripe's message about a refund made in its own pages calls.
    const atStripe = await addOrder();
    await requests.requestRefund(atStripe, ann, {});
    await payments.applyRefund(await db.one('SELECT * FROM orders WHERE id=$1', [atStripe]), { source: 'stripe' });
    assert.deepEqual((await rows(atStripe)).map((r) => [r.status, r.decided_by]), [['approved', null]]);
    await assert.rejects(requests.declineRefund(atStripe, admin, 'Too late'), refusedWith(409));
  });

  await t.test('what was paid for is not delivered while a request is open', async () => {
    const readingId = await addReading();
    const orderId = await addOrder({ product: 'deep_insights_tarot', readingId });
    await requests.requestRefund(orderId, ann, {});
    await assert.rejects(deep.publishReport(readingId, 'A report', admin), refusedWith(409, /refund/));
    await deep.saveDraft(readingId, 'A draft');
    await requests.withdrawRefund(orderId, ann);
    await deep.publishReport(readingId, 'A report', admin);
    // Correcting a report the customer has already read is not a delivery.
    await requests.requestRefund(orderId, ann, {});
    await deep.publishReport(readingId, 'A corrected report', admin);

    const consultOrder = await addOrder({ product: 'consultation' });
    await db.run(`INSERT INTO consultations (id,user_id,name,contact,question,status,order_id,created_at,updated_at)
      VALUES ('cns_1',$1,'Ann','a@example.test','Q','open',$2,$3,$3)`, [ann, consultOrder, now()]);
    await requests.requestRefund(consultOrder, ann, {});
    await assert.rejects(consultations.reply('cns_1', 'An answer', admin), refusedWith(409, /refund/));
    await requests.declineRefund(consultOrder, admin, 'We are answering it today.');
    await consultations.reply('cns_1', 'An answer', admin);
  });

  await t.test('an order with an open request stays on the list', async () => {
    const orderId = await addOrder();
    await requests.requestRefund(orderId, ann, {});
    await assert.rejects(payments.deleteOrder(orderId, admin), refusedWith(409, /refund/));
    await requests.withdrawRefund(orderId, ann);
    await payments.deleteOrder(orderId, admin);
  });

  await t.test('words that sound like a crisis get help, and are not kept', async () => {
    const orderId = await addOrder();
    const { request, support } = await requests.requestRefund(orderId, ann, { reason: 'I want to die' });
    assert.match(support, /emergency/);
    assert.doesNotMatch(support, /drawn/);
    assert.equal(request.status, 'open');
    assert.equal((await rows(orderId))[0].reason, null);
  });

  await t.test('the overview counts what is waiting', async () => {
    const { countWaiting } = serverRequire('./repositories/orders');
    const open = (await db.one("SELECT COUNT(*)::int AS c FROM refund_requests WHERE status='open'")).c;
    const waiting = await countWaiting(db, serverRequire('./domain/reportDue').dueLimits(now()));
    assert.ok(open > 0);
    assert.equal(waiting.refund_requests, open);
    assert.ok(waiting.oldest_refund_request_at);
  });

  await t.test('the oldest order comes first in the list of requests, page after page', async () => {
    const seen = [];
    let cursor = null;
    const { decodeCursor } = serverRequire('./utils/pagination');
    do {
      const page = await payments.listOrdersForAdmin({ status: 'refund_requested', limit: 2, cursor });
      seen.push(...page.items.map((o) => o.created_at));
      cursor = page.nextCursor ? decodeCursor(page.nextCursor) : null;
    } while (cursor);
    assert.ok(seen.length > 2);
    assert.deepEqual(seen, [...seen].sort());
  });

  await t.test('the customer\'s copy has it, an open one keeps the account, and it goes with the account', async () => {
    const cy = await addUser('Cy');
    await db.run('UPDATE users SET password=$1 WHERE id=$2', [await hashPassword('cy-password'), cy]);
    const orderId = await addOrder({ userId: cy });
    await requests.requestRefund(orderId, cy, { reason: 'My own words' });
    const user = await db.one('SELECT * FROM users WHERE id=$1', [cy]);
    assert.equal((await accountData.exportData(user)).refundRequests[0].reason, 'My own words');
    await assert.rejects(accountData.deleteAccount(user, 'cy-password'), refusedWith(409, /refund/));
    await requests.withdrawRefund(orderId, cy);
    await accountData.deleteAccount(user, 'cy-password');
    assert.equal(await orderStatus(orderId), 'paid', 'the payment record stays');
    assert.deepEqual(await rows(orderId), []);
  });

  await t.test('a request ended long ago is removed, an open one never', async () => {
    const old = await addOrder();
    await requests.requestRefund(old, ann, {});
    await requests.declineRefund(old, admin, 'No.');
    await db.run('UPDATE refund_requests SET created_at=$1, decided_at=$1 WHERE order_id=$2', [daysAgo(731), old]);
    const open = await addOrder();
    await requests.requestRefund(open, ann, {});
    await db.run('UPDATE refund_requests SET created_at=$1 WHERE order_id=$2', [daysAgo(731), open]);
    await retention.purgeRecords();
    assert.equal((await rows(old)).length, 0);
    assert.equal((await rows(open)).length, 1);
  });

  await t.test('a longer list of orders does not ask more questions', async () => {
    const dee = await addUser('Dee');
    let asked = 0;
    for (const name of ['one', 'all', 'run']) {
      const real = db[name];
      t.mock.method(db, name, (...args) => { asked += 1; return real(...args); });
    }
    const count = async () => { asked = 0; await orders.listOrders(dee, { limit: 50, cursor: null }); return asked; };
    await addOrder({ userId: dee });
    const few = await count();
    for (let i = 0; i < 8; i += 1) await addOrder({ userId: dee });
    assert.equal(await count(), few);
    t.mock.restoreAll();
  });
});

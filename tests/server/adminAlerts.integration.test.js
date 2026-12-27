'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { useServiceDatabase } = require('./support/serviceDatabase');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const DAY = 24 * 60 * 60 * 1000;
const ago = (iso, days) => new Date(Date.parse(iso) - days * DAY).toISOString();

dbTest('the overview counts recent failures and overdue consultations, and lays out 30 days', { timeout: 120000 }, async (t) => {
  const env = await useServiceDatabase(t, connectionString);
  const { db, now, id } = env;
  const overview = serverRequire('./services/adminOverviewService');
  const consultations = serverRequire('./repositories/consultations');
  const at = now();
  const event = (action, createdAt) => db.run(
    'INSERT INTO audit_logs (id,action,target,meta,created_at) VALUES ($1,$2,$3,$4,$5)',
    [id('log'), action, 'x', '{}', createdAt],
  );
  const paid = (userId, cents, paidAt) => db.run(
    `INSERT INTO orders (id,user_id,product_code,amount_cents,status,paid_at,created_at,updated_at)
     VALUES ($1,$2,'detail_tarot',$3,'paid',$4,$4,$4)`,
    [id('ord'), userId, cents, paidAt],
  );

  await event('ai.generation.error', at);
  await event('ai.generation.error', ago(at, 2));
  await event('ai.generation.error', ago(at, 10));
  await event('email.payment_notice.error', ago(at, 1));
  await event('email.verification.error', ago(at, 3));
  await event('email.smtp_test.error', at);
  await event('order.remove', at);
  await event('payment.duplicate.error', at);
  await event('stripe.dispute', ago(at, 1));
  await event('payment.refund', at);

  const buyer = await env.addUser('Cy');
  await consultations.insertConsultation(db, { id: id('con'), userId: buyer, name: 'Cy', contact: 'c@x.test', question: 'Old', at: ago(at, 3) });
  await consultations.insertConsultation(db, { id: id('con'), userId: buyer, name: 'Cy', contact: 'c@x.test', question: 'New', at });
  await consultations.insertConsultation(db, {
    id: id('con'), userId: buyer, name: 'Cy', contact: 'c@x.test', question: 'Unpaid', status: 'awaiting_payment', at: ago(at, 5),
  });
  await paid(buyer, 300, at);
  await paid(buyer, 700, at);
  await paid(buyer, 500, ago(at, 5));
  await paid(buyer, 900, ago(at, 45));

  const { alerts, trend } = await overview.getStats(now());
  assert.deepEqual(alerts, {
    aiFailures: 2, emailFailures: 2, paymentProblems: 2, consultationsOverdue: 1, overdueHours: 48, reportsOverdue: 0, reportsDueSoon: 0,
    requests: 0, serverErrors: 0, slowRequests: 0, slowNotable: false,
  });

  assert.equal(trend.length, 30);
  const today = new Date().toISOString().slice(0, 10);
  assert.equal(trend[29].day, today);
  assert.equal(trend[29].paidOrders, 2);
  assert.equal(trend[29].revenueCents, 1000);
  assert.equal(trend[29].users, 1, 'the account made today');
  assert.equal(trend[24].revenueCents, 500);
  assert.equal(trend.reduce((sum, d) => sum + d.revenueCents, 0), 1500, 'the 45-day-old order is outside the window');
  assert.equal(trend[0].paidOrders, 0, 'a quiet day is a zero, not a gap');
  assert.deepEqual(trend.map((d) => d.day), [...trend.map((d) => d.day)].sort());
});

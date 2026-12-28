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

dbTest('the order list says which paid orders still fit the 7-day unused refund rule', { timeout: 120000 }, async (t) => {
  const env = await useServiceDatabase(t, connectionString);
  const { db, now, id } = env;
  const payments = serverRequire('./services/paymentVerificationService');
  const consultations = serverRequire('./repositories/consultations');
  const at = now();

  const order = async (userId, product, paidAt, { readingId = null, status = 'paid' } = {}) => {
    const orderId = id('ord');
    await db.run(
      `INSERT INTO orders (id,user_id,reading_id,product_code,amount_cents,status,paid_at,created_at,updated_at)
       VALUES ($1,$2,$3,$4,500,$5,$6,$6,$6)`,
      [orderId, userId, readingId, product, status, paidAt],
    );
    return orderId;
  };
  const reading = async (userId, { detailed = null, deep = null, createdAt = at, updatedAt = at } = {}) => {
    const readingId = id('rd');
    await db.run(
      `INSERT INTO readings (id,user_id,type,question,status,detailed_report,deep_insights_report,created_at,updated_at)
       VALUES ($1,$2,'tarot','q','detail_paid',$3,$4,$5,$6)`,
      [readingId, userId, detailed, deep, createdAt, updatedAt],
    );
    return readingId;
  };

  const ann = await env.addUser('Ann');
  const unusedReport = await order(ann, 'detail_tarot', ago(at, 2), { readingId: await reading(ann) });
  const usedReport = await order(ann, 'detail_tarot', ago(at, 2), { readingId: await reading(ann, { detailed: 'text' }) });
  const oldReport = await order(ann, 'detail_tarot', ago(at, 9), { readingId: await reading(ann) });
  const deepUnpublished = await order(ann, 'deep_insights_tarot', ago(at, 1), { readingId: await reading(ann) });
  const deepPublished = await order(ann, 'deep_insights_tarot', ago(at, 1), { readingId: await reading(ann, { deep: 'text' }) });
  const deepOwed = await order(ann, 'deep_insights_tarot', ago(at, 9), { readingId: await reading(ann) });
  const deepOld = await order(ann, 'deep_insights_tarot', ago(at, 9), { readingId: await reading(ann, { deep: 'text' }) });
  const followUp = async (askedDaysAgo, answer = null) => {
    const readingId = await reading(ann, { deep: 'text' });
    await db.run('UPDATE readings SET followup_question=$1, followup_asked_at=$2, followup_answer=$3 WHERE id=$4', ['And then?', ago(at, askedDaysAgo), answer, readingId]);
    return order(ann, 'deep_insights_tarot', ago(at, 9), { readingId });
  };
  const answerLate = await followUp(4);
  const answerInTime = await followUp(2);
  const answered = await followUp(4, 'So.');
  const pending = await order(ann, 'detail_tarot', ago(at, 1), { status: 'pending' });
  const odd = await order(ann, 'mystery_code', ago(at, 1));

  const consultOrder = await order(ann, 'consultation', ago(at, 1));
  await consultations.insertConsultation(db, { id: id('con'), userId: ann, name: 'Ann', contact: 'a@x', question: 'q', orderId: consultOrder, at });
  const consultOwed = await order(ann, 'consultation', ago(at, 9));
  await consultations.insertConsultation(db, { id: id('con'), userId: ann, name: 'Ann', contact: 'a@x', question: 'q3', orderId: consultOwed, at });
  const consultAnswered = await order(ann, 'consultation', ago(at, 1));
  await consultations.insertConsultation(db, { id: id('con'), userId: ann, name: 'Ann', contact: 'a@x', question: 'q2', orderId: consultAnswered, at });
  await db.run("UPDATE consultations SET status='answered' WHERE order_id=$1", [consultAnswered]);

  const bo = await env.addUser('Bo');
  const memberQuiet = await order(bo, 'membership_advanced_monthly', ago(at, 2));
  await reading(bo, { detailed: 'old text', updatedAt: ago(at, 20), createdAt: ago(at, 20) });

  const cy = await env.addUser('Cy');
  const memberUsed = await order(cy, 'membership_advanced_monthly', ago(at, 3));
  const cyReading = await reading(cy, { detailed: 'new text', updatedAt: ago(at, 1) });
  await db.run("UPDATE readings SET status='detail_unpaid', detail_opened_at=$1, detail_free_by='member' WHERE id=$2", [ago(at, 1), cyReading]);

  const di = await env.addUser('Di');
  const memberBought = await order(di, 'membership_vip_yearly', ago(at, 3));
  await order(di, 'detail_tarot', ago(at, 1));

  const { items } = await payments.listOrdersForAdmin({ status: 'paid', limit: 100 });
  const hint = (orderId) => items.find((o) => o.id === orderId).refund_hint;
  assert.equal(hint(unusedReport).status, 'yes');
  assert.equal(hint(usedReport).status, 'no');
  assert.equal(hint(oldReport).status, 'no');
  assert.equal(hint(deepUnpublished).status, 'yes');
  assert.equal(hint(deepPublished).status, 'no');
  assert.equal(hint(deepOwed).status, 'yes', 'paid 9 days ago and never delivered');
  assert.match(hint(deepOwed).reason, /not delivered/i);
  assert.equal(hint(deepOld).status, 'no');
  assert.equal(hint(answerLate).status, 'check', 'the answer to the follow-up is late');
  assert.equal(hint(answerInTime).status, 'no');
  assert.equal(hint(answered).status, 'no');
  assert.equal(hint(consultOwed).status, 'yes');
  assert.equal(hint(odd).status, 'check');
  assert.equal(hint(consultOrder).status, 'yes');
  assert.equal(hint(consultAnswered).status, 'no');
  assert.equal(hint(memberQuiet).status, 'yes', 'a report from before the payment is not use');
  assert.equal(hint(memberUsed).status, 'no');
  assert.equal(hint(memberBought).status, 'no', 'another paid purchase after the membership counts as use');

  const all = await payments.listOrdersForAdmin({ status: 'pending', limit: 100 });
  assert.equal(all.items.find((o) => o.id === pending).refund_hint, undefined, 'only paid orders get a hint');
});

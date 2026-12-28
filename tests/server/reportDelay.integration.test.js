'use strict';
// A customer whose report is not there after the promised three days is told in the app, once.
const { serverRequire, useServiceDatabase } = require('./support/serviceDatabase');
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const HOUR = 3600 * 1000;

dbTest('customers whose paid report is late', { timeout: 120000 }, async (t) => {
  const { db, addUser, now } = await useServiceDatabase(t, connectionString);
  const { tellOfLateReports } = serverRequire('./services/reportDelayService');
  const { orderReference } = serverRequire('./services/reportFlowService');
  const { buildReadingView } = serverRequire('./services/readingViewService');
  const readings = serverRequire('./repositories/readings');
  const at = now();
  const after = (hours) => new Date(Date.parse(at) + hours * HOUR).toISOString();

  /** An order for a report, paid so many hours ago. */
  async function bought(userId, name, hours, { type = 'tarot', category = 'tarot', status = 'paid', report = null, followUp = null, asked = null } = {}) {
    await db.run(
      `INSERT INTO readings (id,user_id,type,question,status,input_data,result_basic,deep_insights_report,followup_question,followup_asked_at,created_at,updated_at)
       VALUES ($1,$2,$3,'A private question','new','{}','{}',$4,$5,$6,$7,$7)`,
      [`rd_${name}`, userId, type, report, followUp, asked, after(-hours)],
    );
    await db.run(
      `INSERT INTO orders (id,user_id,reading_id,product_code,amount_cents,status,paid_at,created_at,updated_at)
       VALUES ($1,$2,$3,$4,2900,$5,$6,$6,$6)`,
      [`ord_${name}`, userId, `rd_${name}`, `deep_insights_${category}`, status, after(-hours)],
    );
  }
  const notices = async (userId) => (await db.all(
    'SELECT message FROM notifications WHERE user_id=$1 ORDER BY created_at,id', [userId],
  )).map((row) => row.message);
  const sorry = (what, name) => `${what} (order ${orderReference(`ord_${name}`)}) is taking longer than the three days we promised. `
    + 'We are sorry. We are still working on it and will tell you here when it is ready.';

  await t.test('one notice for each late report, not repeated and without the question', async () => {
    const [one, two] = [await addUser('One'), await addUser('Two')];
    await bought(one, 'latecards', 73);
    await bought(two, 'latehand', 100, { type: 'personal_reading', category: 'personal' });
    await Promise.all([tellOfLateReports(at), tellOfLateReports(at)]);
    await tellOfLateReports(after(48));
    assert.deepEqual(await notices(one), [sorry('Your Deep Insights report', 'latecards')]);
    assert.deepEqual(await notices(two), [sorry('Your personal reading', 'latehand')]);
  });

  await t.test('nothing is said while there is time, or when nothing is owed', async () => {
    const who = await addUser('Quiet');
    await bought(who, 'intime', 71);
    await bought(who, 'published', 80, { report: 'Done' });
    await bought(who, 'followup', 80, { report: 'Done', followUp: 'And then?', asked: after(-71) });
    await bought(who, 'refunded', 80, { status: 'refunded' });
    await bought(who, 'asked', 80);
    await db.run(
      `INSERT INTO refund_requests (id,order_id,user_id,status,reason,hint_status,hint_reason,created_at)
       VALUES ('rfr_1','ord_asked',$1,'open','No longer needed','yes','Unused',$2)`, [who, at],
    );
    await tellOfLateReports(at);
    assert.deepEqual(await notices(who), []);

    await db.run("UPDATE refund_requests SET status='declined' WHERE id='rfr_1'");
    await tellOfLateReports(at);
    assert.deepEqual(await notices(who), [sorry('Your Deep Insights report', 'asked')], 'the report is owed again');
    await tellOfLateReports(after(2));
    assert.equal((await notices(who)).length, 3, 'those in time have their turn when their three days are over');
  });

  await t.test('a late answer has its own notice, also when the report was late', async () => {
    const who = await addUser('Asker');
    await bought(who, 'both', 200);
    await tellOfLateReports(after(-100));
    await db.run("UPDATE readings SET deep_insights_report='Done', followup_question='And then?', followup_asked_at=$1 WHERE id='rd_both'", [after(-73)]);
    await Promise.all([tellOfLateReports(at), tellOfLateReports(at)]);
    await tellOfLateReports(after(48));
    assert.deepEqual(await notices(who), [sorry('Your Deep Insights report', 'both'), sorry('The answer to your follow-up question', 'both')]);
  });

  await t.test('the reading says that it is late only while it is', async () => {
    const who = await addUser('Reader');
    await bought(who, 'seenlate', 73);
    await bought(who, 'seensoon', 71);
    const isLate = async (name) => (await buildReadingView(await readings.findForView(db, `rd_${name}`), who)).deepInsights.late;
    assert.equal(await isLate('seenlate'), true);
    assert.equal(await isLate('seensoon'), false);
    await db.run("UPDATE readings SET deep_insights_report='Done' WHERE id='rd_seenlate'");
    assert.equal(await isLate('seenlate'), false);

    const answerLate = async () => (await buildReadingView(await readings.findForView(db, 'rd_seenlate'), who)).deepInsights.followUp.late;
    await db.run("UPDATE readings SET followup_question='And then?', followup_asked_at=$1 WHERE id='rd_seenlate'", [after(-71)]);
    assert.equal(await answerLate(), false);
    await db.run("UPDATE readings SET followup_asked_at=$1 WHERE id='rd_seenlate'", [after(-73)]);
    assert.equal(await answerLate(), true);
    await db.run("UPDATE readings SET followup_answer='So.' WHERE id='rd_seenlate'");
    assert.equal(await answerLate(), false);
  });
});

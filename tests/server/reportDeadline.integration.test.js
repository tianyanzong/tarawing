'use strict';
// Customers are promised a report within three days of paying. An admin is told a day before.
const { serverRequire, useServiceDatabase } = require('./support/serviceDatabase');
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const HOUR = 3600 * 1000;
const SMTP = { enabled: true, host: 'smtp.example.test', port: 587, fromEmail: 'a@example.test', publicSiteUrl: 'https://example.test' };

dbTest('paid reports whose three days run out', { timeout: 120000 }, async (t) => {
  const { db, addUser, now } = await useServiceDatabase(t, connectionString);
  const { remind } = serverRequire('./services/reportDeadlineService');
  const { getStats } = serverRequire('./services/adminOverviewService');
  const { listQueue } = serverRequire('./services/deepInsightsService');
  const at = now();
  const ago = (hours) => new Date(Date.parse(at) - hours * HOUR).toISOString();
  const customer = await addUser('Dee');

  /** An order for a report, paid so many hours ago. */
  async function bought(name, hours, { type = 'tarot', status = 'paid', reading = {}, product = 'deep_insights_tarot' } = {}) {
    await db.run(
      `INSERT INTO readings (id,user_id,type,question,status,input_data,result_basic,deep_insights_report,deep_insights_draft,followup_question,followup_asked_at,created_at,updated_at)
       VALUES ($1,$2,$3,'A private question','new','{}','{}',$4,$5,$6,$7,$8,$8)`,
      [`rd_${name}`, customer, type, reading.report || null, reading.draft || null, reading.followUp || null, reading.asked || null, ago(hours)],
    );
    await db.run(
      `INSERT INTO orders (id,user_id,reading_id,product_code,amount_cents,status,paid_at,created_at,updated_at)
       VALUES ($1,$2,$3,$4,2900,$5,$6,$6,$6)`, [`ord_${name}`, customer, `rd_${name}`, product, status, ago(hours)],
    );
  }
  await bought('new', 47);
  await bought('soon', 49, { reading: { draft: 'A draft' } });
  await bought('late', 73, { type: 'personal_reading', product: 'deep_insights_personal' });
  await bought('published', 60, { reading: { report: 'Done' } });
  await bought('followup', 80, { reading: { report: 'Done', followUp: 'And then?', asked: ago(50) } });
  await bought('justasked', 90, { reading: { report: 'Done', followUp: 'And then?', asked: ago(1) } });
  await bought('refunded', 60, { status: 'refunded' });
  await bought('asked', 60);
  await db.run(
    `INSERT INTO refund_requests (id,order_id,user_id,status,reason,hint_status,hint_reason,created_at)
     VALUES ('rfr_1','ord_asked',$1,'open','No longer needed','yes','Unused',$2)`, [customer, at],
  );
  const emails = async () => (await db.all("SELECT payload FROM jobs WHERE kind='email' ORDER BY created_at")).map((row) => row.payload);

  await t.test('the overview counts them, without those a refund decision holds up', async () => {
    const { alerts } = await getStats(at);
    assert.equal(alerts.reportsDueSoon, 2);
    assert.equal(alerts.reportsOverdue, 1);
  });

  await t.test('the queue says when each report is due', async () => {
    const queue = new Map((await listQueue(at)).map((row) => [row.reading_id, row]));
    assert.equal(queue.get('rd_new').due_status, 'later');
    assert.equal(queue.get('rd_soon').due_status, 'soon');
    assert.equal(queue.get('rd_soon').due_at, ago(49 - 72));
    assert.equal(queue.get('rd_late').due_status, 'overdue');
    assert.equal(queue.get('rd_asked').refund_requested, true);
    assert.equal(queue.get('rd_followup').due_at, ago(50 - 72), 'an answer is due three days after the question');
    assert.equal(queue.get('rd_followup').due_status, 'soon');
    assert.equal(queue.get('rd_justasked').due_status, 'later');
  });

  await t.test('nobody is marked as told while the site cannot send email', async () => {
    await remind(at);
    assert.deepEqual(await emails(), []);
    assert.equal((await db.one('SELECT COUNT(*)::int AS c FROM orders WHERE report_reminded_at IS NOT NULL')).c, 0);
  });

  await t.test('one email names what is due, once, without the question or the customer', async () => {
    await db.run(
      `INSERT INTO settings (key,value,updated_at) VALUES ('site',$1,$2) ON CONFLICT (key) DO UPDATE SET value=$1`,
      [JSON.stringify({ smtp: SMTP, adminNotifyEmail: 'owner@example.test' }), at],
    );
    await Promise.all([remind(at), remind(at)]);
    await remind(at);
    const sent = await emails();
    assert.equal(sent.length, 1, JSON.stringify(sent));
    assert.equal(sent[0].type, 'admin');
    assert.equal(sent[0].path, '/admin/deep-insights');
    assert.equal(sent[0].subject, '3 reports and answers need you, 1 is overdue');
    const text = sent[0].lines.join('\n');
    assert.match(text, /rd_late.*overdue/);
    assert.match(text, /rd_soon.*draft/);
    assert.match(text, /Follow-up question of reading rd_followup .*not answered yet/);
    assert.doesNotMatch(text, /rd_(new|published|justasked|refunded|asked)|private question|and then|dee1?@/i);
  });

  await t.test('a report that comes due later gets its own email', async () => {
    await remind(new Date(Date.parse(at) + 2 * HOUR).toISOString());
    const sent = await emails();
    assert.equal(sent.length, 2);
    assert.equal(sent[1].subject, 'A paid report must be ready soon');
    assert.match(sent[1].lines.join('\n'), /rd_new/);
  });

  await t.test('once the three days are over there is a second email, and no third', async () => {
    const overdueAt = new Date(Date.parse(at) + 24 * HOUR).toISOString();
    await Promise.all([remind(overdueAt), remind(overdueAt)]);
    await remind(new Date(Date.parse(at) + 200 * HOUR).toISOString());
    const sent = (await emails()).slice(2);
    assert.equal(sent.length, 2, JSON.stringify(sent));
    assert.equal(sent[0].subject, '2 reports and answers are overdue');
    assert.match(sent[0].lines.join('\n'), /rd_followup.*overdue/);
    assert.match(sent[0].lines.join('\n'), /rd_soon.*overdue/);
    assert.doesNotMatch(sent[0].lines.join('\n'), /rd_late/, 'its first email said so already');
    assert.match(sent[1].lines.join('\n'), /rd_new.*overdue/);
    assert.match(sent[1].lines.join('\n'), /rd_justasked.*overdue/);
  });

  await t.test('once a refund is declined the report counts again', async () => {
    await db.run("UPDATE refund_requests SET status='declined' WHERE id='rfr_1'");
    await remind(at);
    assert.match((await emails())[4].lines.join('\n'), /rd_asked/);
    assert.equal((await getStats(at)).alerts.reportsDueSoon, 3);
  });
});

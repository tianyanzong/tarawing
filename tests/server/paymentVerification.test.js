'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
// How a verified payment starts Deep Insights. The database, the AI providers
// and the notifications are stubbed, so this runs without PostgreSQL.
const test = require('node:test');
const assert = require('node:assert/strict');
const { db } = serverRequire('./db');
const aiReading = serverRequire('./services/aiReading');
const paymentSettings = serverRequire('./services/paymentService');
const notifications = serverRequire('./services/reportNotificationService');

const ORDER = {
  id: 'ord_stub', user_id: 'usr_stub', reading_id: 'rd_stub',
  product_code: 'deep_insights_tarot', status: 'deep_insights_tobepaid', amount_cents: 100,
};
const READING = {
  id: ORDER.reading_id, type: 'tarot', question: 'Q', status: 'detail_paid',
  result_basic: { cards: [] },
};
/** Requires a service again, so it picks up the stubs in place now. */
function fresh(path) {
  delete serverRequire.cache[serverRequire.resolve(path)];
  return serverRequire(path);
}

test('verifying a payment queues its report in the transaction that pays it', async (t) => {
  const inside = [];
  t.mock.method(db, 'one', async () => ORDER);
  t.mock.method(db, 'run', async () => { throw new Error('written outside the transaction'); });
  t.mock.method(db, 'tx', async (work) => work({
    one: async (sql, params) => {
      if (/INSERT INTO jobs/.test(sql)) { inside.push(params[1]); return { id: 'job_stub' }; }
      if (/FROM settings/.test(sql)) return { value: { aiMechanism: { autoGenerateOnPayment: true } } };
      return READING;
    },
    run: async () => ({ rowCount: 1 }),
  }));
  const result = await serverRequire('./services/paymentVerificationService').verifyPayment(ORDER.id, { id: 'adm_stub', username: 'stub' });
  assert.equal(result.verified, true);
  assert.deepEqual(inside, ['deep_insights']);
});

for (const alreadyWritten of [false, true]) {
  const name = alreadyWritten
    ? 'automatic Deep Insights never replace a report or draft written meanwhile'
    : 'automatic Deep Insights are kept as a draft and not shown to the customer';
  test(name, async (t) => {
    t.mock.method(paymentSettings, 'getAiMechanismSettings', async () => ({ autoGenerateOnPayment: true }));
    t.mock.method(aiReading, 'generateAiReading', async () => ({ ok: true, text: 'Generated', providerName: 'Stub' }));
    let announced = 0;
    t.mock.method(notifications, 'notifyReportReady', async () => { announced += 1; });
    const { deepInsightsHandler } = fresh('./services/deepInsightsService');
    const writes = [];
    t.mock.method(db, 'one', async (sql) => (/FROM settings/.test(sql) ? { value: {} } : READING));
    t.mock.method(db, 'run', async (sql) => {
      writes.push(sql);
      const conditional = sql.includes('deep_insights_report IS NULL');
      return { rowCount: conditional && alreadyWritten ? 0 : 1 };
    });

    await deepInsightsHandler.run({}, { reading_id: READING.id });

    const readingWrites = writes.filter((sql) => /UPDATE readings/.test(sql));
    assert.equal(readingWrites.length, 1);
    assert.match(readingWrites[0], /SET deep_insights_draft/);
    assert.match(readingWrites[0], /deep_insights_report IS NULL AND deep_insights_draft IS NULL/);
    assert.equal(announced, 0);
  });
}

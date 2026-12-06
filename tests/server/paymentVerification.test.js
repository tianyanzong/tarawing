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
const { logger } = serverRequire('./utils/logger');

const ORDER = {
  id: 'ord_stub', user_id: 'usr_stub', reading_id: 'rd_stub',
  product_code: 'deep_insights_tarot', status: 'deep_insights_tobepaid', amount_cents: 100,
};
const READING = {
  id: ORDER.reading_id, type: 'tarot', question: 'Q', status: 'detail_paid',
  result_basic: { cards: [] },
};
const FAILED = 'Deep Insights generation failed after verified payment';

/** Requires a service again, so it picks up the stubs in place now. */
function fresh(path) {
  delete serverRequire.cache[serverRequire.resolve(path)];
  return serverRequire(path);
}

const within = (promise, ms) => Promise.race([
  promise,
  new Promise((_resolve, reject) => { setTimeout(() => reject(new Error('still waiting')), ms); }),
]);

/** Verifies ORDER with `finish` in place of the real generator. */
function verifyWith(t, finish) {
  t.mock.method(fresh('./services/deepInsightsService'), 'finishDeepInsightsPayment', finish);
  const service = fresh('./services/paymentVerificationService');
  t.mock.method(db, 'one', async () => ORDER);
  t.mock.method(db, 'tx', async (work) => work({
    one: async () => READING,
    run: async () => ({ rowCount: 1 }),
  }));
  return service.verifyPayment(ORDER.id, { id: 'adm_stub', username: 'stub' });
}

test('verifying a payment does not wait for Deep Insights to be written', async (t) => {
  let started = false;
  const result = await within(
    verifyWith(t, () => { started = true; return new Promise(() => {}); }),
    500,
  );

  assert.equal(result.verified, true);
  assert.equal(started, true);
});

test('a failure while writing Deep Insights is logged, not thrown', async (t) => {
  const logged = [];
  t.mock.method(logger, 'error', (message) => logged.push(message));
  const result = await verifyWith(t, async () => { throw new Error('database gone'); });
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(result.verified, true);
  assert.deepEqual(logged, [FAILED]);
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
    const service = fresh('./services/deepInsightsService');
    const writes = [];
    const database = {
      one: async () => READING,
      run: async (sql) => {
        writes.push(sql);
        const conditional = sql.includes('deep_insights_report IS NULL');
        return { rowCount: conditional && alreadyWritten ? 0 : 1 };
      },
    };

    const result = await service.finishDeepInsightsPayment(ORDER, ORDER.user_id, database);

    assert.equal(result.status, alreadyWritten ? 'superseded' : 'draft');
    const readingWrites = writes.filter((sql) => /UPDATE readings/.test(sql));
    assert.equal(readingWrites.length, 1);
    assert.match(readingWrites[0], /SET deep_insights_draft/);
    assert.match(readingWrites[0], /deep_insights_report IS NULL AND deep_insights_draft IS NULL/);
    assert.equal(announced, 0);
  });
}

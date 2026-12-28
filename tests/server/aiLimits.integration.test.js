'use strict';
// AI drafts that nobody asked for by hand stop at a daily limit and go to a person.
const { serverRequire, useServiceDatabase } = require('./support/serviceDatabase');
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const REPORT = JSON.stringify({
  summary: 'The matter is still open.',
  dimension_analysis: [{ title: 'What is open', basis: ['The Star'], analysis: 'A line of the report. '.repeat(30) }],
  actionable_advice: { title: 'This week', steps: ['Ask one person on Monday.'] },
  caution: { title: 'Worth checking', text: 'You may be in a hurry.' },
});

dbTest('daily limits and usage of AI drafts', { timeout: 120000 }, async (t) => {
  const { db, id, now, addUser } = await useServiceDatabase(t, connectionString);
  const { encryptSecret } = serverRequire('./services/secretBox');
  const { FinalJobError } = serverRequire('./services/jobRunner');
  const { ACCOUNT_DAILY_DRAFTS, SITE_DAILY_DRAFTS } = serverRequire('./services/aiUsageService');
  const { deepInsightsHandler } = serverRequire('./services/deepInsightsService');
  const { purgeRecords } = serverRequire('./services/retentionService');

  const endpoint = { id: 'ai', name: 'AI', adapter: 'openai', model: 'm', enabled: true, order: 0, apiKeyEncrypted: encryptSecret('key') };
  await db.run(
    `INSERT INTO settings (key,value,updated_at) VALUES ('site',$1,$2)
     ON CONFLICT (key) DO UPDATE SET value=$1`,
    [JSON.stringify({ aiMechanism: { autoGenerateOnPayment: true, endpoints: [endpoint] } }), now()],
  );
  let calls = 0;
  t.mock.method(global, 'fetch', async () => {
    calls += 1;
    return new Response(JSON.stringify({
      choices: [{ message: { content: REPORT } }], usage: { prompt_tokens: 100, completion_tokens: 200 },
    }), { status: 200 });
  });

  async function draft(userId, payload = {}) {
    const readingId = id('rd');
    await db.run(
      `INSERT INTO readings (id,user_id,type,question,status,input_data,result_basic,created_at,updated_at)
       VALUES ($1,$2,'tarot','Q','new','{}','{"cards":[]}',$3,$3)`, [readingId, userId, now()],
    );
    await deepInsightsHandler.run(payload, { reading_id: readingId, payload });
  }
  const limited = (error) => error instanceof FinalJobError && /daily limit/i.test(error.message);
  const fill = (key, count) => db.run('UPDATE rate_limit_buckets SET count=$1 WHERE key=$2', [count, key]);

  await t.test('a call is recorded with its tokens and without the customer', async () => {
    await draft(await addUser('One'));
    const [row, ...others] = await db.all('SELECT * FROM ai_calls');
    assert.equal(others.length, 0);
    const { deep_insights_draft_doc: doc } = await db.one('SELECT deep_insights_draft_doc FROM readings');
    assert.deepEqual(doc.sections.map(({ heading }) => heading), ['', 'What is open', 'This week', 'Worth checking']);
    const { id: callId, at, ...rest } = row;
    assert.ok(callId && at);
    assert.deepEqual(rest, { provider_id: 'ai', model: 'm', outcome: 'used', input_tokens: 100, output_tokens: 200 });
  });

  await t.test('one account stops at its limit; others and an admin asking go on', async () => {
    const userId = await addUser('Many');
    await draft(userId);
    await fill(`ai:account:${userId}`, ACCOUNT_DAILY_DRAFTS);
    const { count: siteBefore } = await db.one("SELECT count FROM rate_limit_buckets WHERE key='ai:site'");
    const before = calls;
    await assert.rejects(draft(userId), limited);
    assert.equal(calls, before, 'no provider was asked');
    assert.equal((await db.one("SELECT count FROM rate_limit_buckets WHERE key='ai:site'")).count, siteBefore, 'a refusal uses nothing of the site limit');
    await draft(userId, { manual: true, replaces: null });
    await draft(await addUser('Other'));
    assert.equal(calls, before + 2);
  });

  await t.test('the whole site stops at its limit, and a day later goes on', async () => {
    await fill('ai:site', SITE_DAILY_DRAFTS);
    await assert.rejects(draft(await addUser('Late')), limited);
    await db.run("UPDATE rate_limit_buckets SET reset_at=0 WHERE key='ai:site'");
    await draft(await addUser('Next'));
  });

  await t.test('the summary counts days, models and tokens, and names the provider', async () => {
    const { getSummary } = serverRequire('./services/aiUsageService');
    await db.run('DELETE FROM ai_calls');
    const at = (days) => new Date(Date.now() - days * 86400000).toISOString();
    const add = (days, provider, outcome, input, output) => db.run(
      'INSERT INTO ai_calls (id,at,provider_id,model,outcome,input_tokens,output_tokens) VALUES ($1,$2,$3,$4,$5,$6,$7)',
      [id('aic'), at(days), provider, 'm', outcome, input, output],
    );
    await add(0, 'ai', 'used', 100, 200);
    await add(2, 'ai', 'unusable', 10, 20);
    await add(2, 'gone', 'failed', null, null);
    await add(40, 'ai', 'used', 9999, 9999);
    await db.run("UPDATE rate_limit_buckets SET count=3 WHERE key='ai:site'");

    const summary = await getSummary(7);
    assert.equal(summary.series.length, 7);
    assert.deepEqual(summary.series.at(-1), { day: at(0).slice(0, 10), used: 1, unusable: 0, failed: 0, input_tokens: 100, output_tokens: 200 });
    assert.deepEqual(summary.series.at(-3), { day: at(2).slice(0, 10), used: 0, unusable: 1, failed: 1, input_tokens: 10, output_tokens: 20 });
    assert.deepEqual(summary.totals, { used: 1, unusable: 1, failed: 1, input_tokens: 110, output_tokens: 220 });
    assert.deepEqual(summary.models, [
      { provider: 'AI', model: 'm', used: 1, unusable: 1, failed: 0, input_tokens: 110, output_tokens: 220 },
      { provider: null, model: 'm', used: 0, unusable: 0, failed: 1, input_tokens: 0, output_tokens: 0 },
    ]);
    assert.deepEqual(summary.limits, { site_used: 3, site: SITE_DAILY_DRAFTS, account: ACCOUNT_DAILY_DRAFTS });
    assert.equal(JSON.stringify(summary).includes('apiKey'), false);

    await db.run("UPDATE rate_limit_buckets SET reset_at=0 WHERE key='ai:site'");
    assert.equal((await getSummary(7)).limits.site_used, 0, 'the 24 hours are over');
  });

  await t.test('old call records are removed', async () => {
    await db.run("UPDATE ai_calls SET at='2020-01-01T00:00:00.000Z' WHERE id=(SELECT id FROM ai_calls LIMIT 1)");
    const { c } = await db.one('SELECT COUNT(*)::int AS c FROM ai_calls');
    await purgeRecords(db);
    assert.equal((await db.one('SELECT COUNT(*)::int AS c FROM ai_calls')).c, c - 1);
  });
});

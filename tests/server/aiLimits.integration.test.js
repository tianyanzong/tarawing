'use strict';
// AI drafts that nobody asked for by hand stop at a daily limit and go to a person.
const { serverRequire, useServiceDatabase } = require('./support/serviceDatabase');
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const REPORT = 'A calm and specific sentence about the cards. '.repeat(20);

dbTest('daily limits and usage of AI drafts', { timeout: 120000 }, async (t) => {
  const { db, id, now, addUser } = await useServiceDatabase(t, connectionString);
  const { encryptSecret } = serverRequire('./services/settingsSecurity');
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

  await t.test('old call records are removed', async () => {
    await db.run("UPDATE ai_calls SET at='2020-01-01T00:00:00.000Z' WHERE id=(SELECT id FROM ai_calls LIMIT 1)");
    const { c } = await db.one('SELECT COUNT(*)::int AS c FROM ai_calls');
    await purgeRecords(db);
    assert.equal((await db.one('SELECT COUNT(*)::int AS c FROM ai_calls')).c, c - 1);
  });
});

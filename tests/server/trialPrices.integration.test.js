'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
serverRequire('dotenv').config({ quiet: true });

// What a free trial makes cheaper: reports, not the answers a person writes.
const assert = require('node:assert/strict');
const test = require('node:test');
const { useServiceDatabase } = require('./support/serviceDatabase');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const DAY = 24 * 60 * 60 * 1000;
const HUMAN = ['deep_insights_personal', 'consultation'];

dbTest('the prices of a free trial', { timeout: 120000 }, async (t) => {
  const env = await useServiceDatabase(t, connectionString);
  const { db, id } = env;
  const memberships = serverRequire('./services/membershipService');
  const { priceFor } = serverRequire('./services/pricingService');
  const { detailTerms } = serverRequire('./services/detailAccessService');
  await serverRequire('./db/seed/settings').seedSettings(db);
  const inDays = (days) => new Date(Date.now() + days * DAY).toISOString();
  const percent = async (userId, key) => (await priceFor(userId, key)).discountPercent;
  const customer = async (name, accountDays = 60) => {
    const userId = await env.addUser(name);
    await db.run('UPDATE users SET created_at=$1, email_verified_at=$1 WHERE id=$2', [inDays(-accountDays), userId]);
    return userId;
  };
  const period = (userId, source, from, to, level = 'advanced') => db.run(
    `INSERT INTO memberships (id,user_id,level,source,starts_at,ends_at,created_at) VALUES ($1,$2,$3,$4,$5,$6,$5)`,
    [id('mem'), userId, level, source, inDays(from), inDays(to)],
  );

  await t.test('reports are cheaper, personal readings and consultations are not', async () => {
    const who = await customer('Trial');
    await memberships.startTrial(who);
    assert.equal(await percent(who, 'detail_tarot'), 40);
    assert.equal(await percent(who, 'deep_insights_tarot'), 25);
    assert.equal(await percent(who, 'deep_insights_forecast'), 10);
    for (const key of HUMAN) assert.deepEqual([key, await percent(who, key), (await priceFor(who, key)).cents], [key, 0, 8900]);
  });

  await t.test('whoever bought a plan during the trial pays the member price at once', async () => {
    const who = await customer('Buyer');
    await memberships.startTrial(who);
    await period(who, 'purchase', 7, 37);
    for (const key of HUMAN) assert.equal(await percent(who, key), 10, key);
  });

  await t.test('a bought or given membership has every discount, one that ended has none', async () => {
    const given = await customer('Given');
    await period(given, 'admin', -1, 29);
    for (const key of HUMAN) assert.equal(await percent(given, key), 10, key);
    const past = await customer('Past');
    await period(past, 'purchase', -40, -10);
    await memberships.startTrial(past);
    for (const key of HUMAN) assert.equal(await percent(past, key), 0, key);
  });

  await t.test('the free days and a trial go together, and the lower price counts', async () => {
    const fresh = await customer('Fresh', 6);
    await memberships.startTrial(fresh);
    const during = await detailTerms(fresh, 'forecast');
    assert.deepEqual([during.free, during.freeBy], [true, 'new_account']);
    await db.run('UPDATE users SET created_at=$1 WHERE id=$2', [inDays(-8), fresh]);
    const after = await detailTerms(fresh, 'forecast');
    assert.deepEqual([after.free, after.price.cents], [false, 1140]);
  });
});

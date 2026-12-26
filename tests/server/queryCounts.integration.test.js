'use strict';
// How often one request asks the database. A page that asks for the same thing again
// and again still works, only slower, so nothing else would notice.
const { serverRequire, useServiceDatabase } = require('./support/serviceDatabase');
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;

const SMTP = { enabled: true, host: 'smtp.example.test', port: 587, fromEmail: 'a@example.test', publicSiteUrl: 'https://example.test' };
const RESULT = { cards: [{ position: 'Draw', card: { id: 0, name: 'The Fool' }, reversed: false }] };

dbTest('questions to the database', { timeout: 120000 }, async (t) => {
  const { db, addUser, now } = await useServiceDatabase(t, connectionString);
  const { signUserToken } = serverRequire('./utils/signInTokens');
  const { updateSettings, getAdminSettings } = serverRequire('./services/settingsService');
  const { createApp } = serverRequire('./app');
  const server = createApp().listen(0, '127.0.0.1');
  t.after(() => server.close());
  await new Promise((resolve) => { server.once('listening', resolve); });

  await db.run(
    `INSERT INTO settings (key,value,updated_at) VALUES ('site',$1,$2) ON CONFLICT (key) DO UPDATE SET value=$1`,
    [JSON.stringify({ smtp: SMTP, tagline: 'Before', pricing: { tarot: { detail: 311, deepInsights: 622 } } }), now()],
  );
  const userId = await addUser('Counted');
  await db.run('UPDATE users SET last_active=$1 WHERE id=$2', [now(), userId]);
  await db.run(
    `INSERT INTO readings (id,user_id,type,question,status,input_data,result_basic,created_at,updated_at)
     VALUES ('rd_counted',$1,'tarot','Q','new','{}',$2,$3,$3)`, [userId, JSON.stringify(RESULT), now()],
  );

  const asked = [];
  for (const name of ['one', 'all', 'run', 'query']) {
    const real = db[name];
    t.mock.method(db, name, (sql, params) => { asked.push(sql.replace(/\s+/g, ' ').slice(0, 90)); return real(sql, params); });
  }
  const cookie = `tarawing_user=${signUserToken({ id: userId })}`;
  async function get(path, { signedIn = true } = {}) {
    asked.length = 0;
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, { headers: signedIn ? { cookie } : {} });
    const { data } = await response.json();
    assert.equal(response.status, 200, path);
    return { data, count: asked.length, what: `${path} asked ${asked.length}:\n${asked.join('\n')}` };
  }

  await t.test('the price list', async () => {
    const { data, count, what } = await get('/api/pricing');
    assert.equal(data.member.prices.find((row) => row.key === 'deep_insights_tarot').baseCents, 622);
    assert.equal(data.tarot.deepInsights, 622);
    assert.ok(count <= 5, what);
  });

  await t.test('one reading', async () => {
    const { data, count, what } = await get('/api/readings/rd_counted');
    assert.equal(data.pricing.deepInsightsCents, 622);
    assert.equal(data.pricing.detailCents, 311);
    assert.equal(data.pricing.detailNeedsEmail, true, 'the mail settings are read as well');
    assert.ok(count <= 6, what);
  });

  await t.test('an order is priced from the database, not from what pages remember', async () => {
    const { priceFor } = serverRequire('./services/pricingService');
    const setPrice = (cents) => db.run(
      `UPDATE settings SET value=jsonb_set(value,'{pricing,tarot,deepInsights}',$1::jsonb) WHERE key='site'`, [String(cents)],
    );
    await get('/api/pricing');
    await setPrice(999);
    assert.equal((await priceFor(userId, 'deep_insights_tarot')).baseCents, 999);
    await setPrice(622);
  });

  await t.test('public pages share one reading of the settings, and a save shows at once', async () => {
    await get('/api/settings', { signedIn: false });
    const again = await get('/api/settings', { signedIn: false });
    assert.equal(again.data.tagline, 'Before');
    assert.equal(again.what.includes("key='site'"), false, again.what);
    const { version } = await getAdminSettings();
    await updateSettings({ version, tagline: 'After' }, { id: 'adm_x', username: 'x', isSuper: true });
    assert.equal((await get('/api/settings', { signedIn: false })).data.tagline, 'After');
  });

  await t.test('the list of readings leaves the cards out', async () => {
    const { data } = await get('/api/readings');
    assert.equal(data.items[0].id, 'rd_counted');
    assert.equal('resultBasic' in data.items[0], false);
  });

  await t.test('opening the detailed report stores no AI prompt', async () => {
    const { openDetail } = serverRequire('./services/readingService');
    await db.run('UPDATE users SET email_verified_at=$1 WHERE id=$2', [now(), userId]);
    assert.ok((await openDetail('rd_counted', userId)).detailedReport);
    const row = await db.one("SELECT detailed_report, ai_prompt FROM readings WHERE id='rd_counted'");
    assert.ok(row.detailed_report);
    assert.equal(row.ai_prompt, null);
  });

  await t.test('the last visit is written once in a few minutes', async () => {
    const writes = () => asked.filter((sql) => sql.startsWith('UPDATE users SET last_active')).length;
    await get('/api/readings');
    assert.equal(writes(), 0, 'seen a moment ago');
    await db.run('UPDATE users SET last_active=$1 WHERE id=$2', [new Date(Date.now() - 6 * 60 * 1000).toISOString(), userId]);
    await get('/api/readings');
    assert.equal(writes(), 1, 'seen six minutes ago');
  });
});

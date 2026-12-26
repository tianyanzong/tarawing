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

  await t.test('a reading is shown without its drafts, and looks as it does from the whole row', async () => {
    const readings = serverRequire('./repositories/readings');
    const { buildReadingView } = serverRequire('./services/readingViewService');
    const doc = JSON.stringify({ version: 1, sections: [] });
    await db.run(
      `UPDATE readings SET share_key='shr_x', outcome_note='n', outcome_at='o', simple_report='s', simple_report_doc=$1, detailed_report_doc=$1,
         deep_insights_report='d', deep_insights_report_doc=$1, deep_insights_draft='SECRET', followup_question='fq', followup_asked_at='fa',
         followup_answer='a', followup_answered_at='aa', followup_draft='SECRET', admin_notes='SECRET' WHERE id='rd_counted'`, [doc],
    );
    await db.run(
      `INSERT INTO orders (id,user_id,reading_id,product_code,amount_cents,status,created_at,updated_at)
       VALUES ('ord_counted',$1,'rd_counted','deep_insights_tarot',1,'paid',$2,$2)`, [userId, now()],
    );
    const part = await readings.findForView(db, 'rd_counted');
    const view = await buildReadingView(part, userId);
    assert.deepEqual(view, await buildReadingView(await readings.findById(db, 'rd_counted'), userId));
    assert.equal(view.deepInsights.followUp.answer, 'a');
    assert.equal(JSON.stringify(part).includes('SECRET'), false);
    const access = await readings.findAccess(db, 'rd_counted');
    assert.deepEqual(Object.keys(access).sort(), ['id', 'question', 'share_key', 'status', 'type', 'user_id']);
  });

  await t.test('the library and the FAQ are read once for everybody, and a change shows at once', async () => {
    const content = serverRequire('./services/contentService');
    const admin = { id: 'adm_x', username: 'x' };
    const article = { title: 'One', slug: 'one', category: 'c', body: 'Text', published: true };
    const { id: articleId } = await content.saveArticle(article, admin);
    const { data } = await get('/api/library', { signedIn: false });
    const listed = data.find((entry) => entry.slug === 'one');
    assert.deepEqual(Object.keys(listed).sort(), ['category', 'createdAt', 'id', 'slug', 'title']);
    const again = await get('/api/library/one', { signedIn: false });
    assert.equal(again.data.body, 'Text');
    assert.equal(again.count, 0, again.what);

    await content.saveArticle({ ...article, id: articleId, body: 'Changed' }, admin);
    assert.equal((await get('/api/library/one', { signedIn: false })).data.body, 'Changed');
    await content.saveArticle({ ...article, id: articleId, published: false }, admin);
    await assert.rejects(content.getPublishedArticle('one'), { status: 404 });
    await content.saveArticle({ ...article, id: articleId }, admin);
    await content.deleteArticle(articleId, admin);
    await assert.rejects(content.getPublishedArticle('one'), { status: 404 });

    await get('/api/faq', { signedIn: false });
    const faqId = await content.createFaq({ question: 'New?', answer: 'Yes', category: 'c', sortOrder: 1 }, admin);
    const has = async () => (await get('/api/faq', { signedIn: false })).data.some((entry) => entry.id === faqId);
    assert.equal(await has(), true);
    await content.deleteFaq(faqId, admin);
    assert.equal(await has(), false);
  });

  await t.test('the visitor page leaves the totals to the timer, except first thing in a new day', async (sub) => {
    const visits = serverRequire('./services/visitService');
    const folds = () => asked.filter((sql) => sql.startsWith('INSERT INTO visit_daily ')).length;
    await visits.maintain();
    asked.length = 0;
    await visits.getSummary(7);
    assert.equal(folds(), 0);
    const day = now().slice(0, 10);
    await db.run(
      "INSERT INTO page_views (id,at,day,path,visitor,device,signed_in) VALUES ('pv_x',$1,$2,'/faq','v','desktop',false)", [now(), day],
    );
    sub.mock.timers.enable({ apis: ['Date'], now: Date.now() + 86_400_000 });
    const tomorrow = await visits.getSummary(7);
    assert.equal(tomorrow.series.find((row) => row.day === day).views, 1, 'yesterday is counted before the timer comes round');
    asked.length = 0;
    await visits.getSummary(7);
    assert.equal(folds(), 0);
  });

  await t.test('the kinds of audit event are complete, each once, in order', async () => {
    const { listEventTypes } = serverRequire('./repositories/auditLogs');
    const { recordAuditEvent } = serverRequire('./services/auditService');
    for (const eventType of ['zz.last', 'aa.first', 'zz.last', 'email.x.error']) await recordAuditEvent(db, { eventType, message: 'm' });
    const plain = await db.all('SELECT DISTINCT action FROM audit_logs ORDER BY action');
    assert.deepEqual(await listEventTypes(db), plain);
    assert.ok(plain.length >= 4);
    await db.run('DELETE FROM audit_logs');
    assert.deepEqual(await listEventTypes(db), []);
  });

  await t.test('notifications are indexed by person and time', async () => {
    const names = (await db.all("SELECT indexname FROM pg_indexes WHERE schemaname=current_schema() AND tablename='notifications'")).map((row) => row.indexname);
    assert.ok(names.includes('idx_notif_user_created'));
    assert.equal(names.includes('idx_notif_user'), false);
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

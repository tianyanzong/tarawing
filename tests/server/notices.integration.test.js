'use strict';
// What the bell shows: the words of each notice, where it leads, and what counts as read.
const { serverRequire, useServiceDatabase } = require('./support/serviceDatabase');
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;

dbTest('notices in the account', { timeout: 120000 }, async (t) => {
  const { db, addUser, now } = await useServiceDatabase(t, connectionString);
  const notices = serverRequire('./services/notificationService');
  const { notifyReportReady } = serverRequire('./services/reportNotificationService');
  const { publishAnswer } = serverRequire('./services/followUpService');
  const consultations = serverRequire('./services/consultationService');
  const { deleteReading } = serverRequire('./services/readingService');
  const { getAdminSettings, updateSettings } = serverRequire('./services/settingsService');
  const admin = { id: 'adm_text', username: 'text', role: 'admin', isSuper: false };

  async function addReading(userId, id, { type = 'tarot', report = null, asked = null } = {}) {
    await db.run(
      `INSERT INTO readings (id,user_id,type,question,status,input_data,result_basic,deep_insights_report,followup_question,followup_asked_at,created_at,updated_at)
       VALUES ($1,$2,$3,'A private question','new','{}','{}',$4,$5,$6,$7,$7)`,
      [id, userId, type, report, asked, asked && now(), now()],
    );
  }
  const newest = async (userId) => (await notices.listNotifications(userId))[0];

  await t.test('a report, a personal reading and a follow-up answer lead to their reading', async () => {
    const ann = await addUser('Ann');
    await addReading(ann, 'rd_cards', { report: 'Text', asked: 'And then?' });
    await db.run(
      `INSERT INTO orders (id,user_id,reading_id,product_code,amount_cents,status,paid_at,created_at,updated_at)
       VALUES ('ord_cards',$1,'rd_cards','deep_insights_tarot',2900,'paid',$2,$2,$2)`, [ann, now()],
    );
    await addReading(ann, 'rd_person', { type: 'personal_reading' });

    await notifyReportReady(db, 'rd_cards', ann, 'detail');
    assert.partialDeepStrictEqual(await newest(ann), { title: 'Your report is ready', message: 'Your Detailed report is ready.', link: '/readings/rd_cards' });
    await notifyReportReady(db, 'rd_person', ann, 'deep_insights');
    assert.partialDeepStrictEqual(await newest(ann), { title: 'Your personal reading is ready', link: '/readings/rd_person#deep-insights' });
    await publishAnswer('rd_cards', 'The answer', admin);
    assert.partialDeepStrictEqual(await newest(ann), { message: 'The answer to your follow-up question is ready.', link: '/readings/rd_cards#deep-insights' });
  });

  await t.test('an answered consultation leads to its question', async () => {
    const bea = await addUser('Bea');
    await db.run(
      "INSERT INTO consultations (id,user_id,question,status,created_at,updated_at) VALUES ('con_1',$1,'Private','open',$2,$2)", [bea, now()],
    );
    await consultations.reply('con_1', 'An answer', admin);
    const notice = await newest(bea);
    assert.equal(notice.link, '/dashboard?tab=questions#question-con_1');
    assert.doesNotMatch(notice.message, /Private|An answer/);
  });

  await t.test('an admin words a notice from then on; what was sent before stays as it was', async () => {
    const cat = await addUser('Cat');
    const send = () => notices.sendNotice(db, 'trial_ended', { userId: cat, variables: { level: 'VIP' }, link: '/membership' });
    await send();
    const { version } = await getAdminSettings();
    const own = { kind: 'trial_ended', title: 'Bye {{level}}', message: 'Your {{level}} days are over.', updatedAt: now() };
    const saved = await updateSettings({ version, notificationTemplates: [own] }, admin);
    assert.deepEqual(saved.notificationTemplates, [own]);
    await send();
    const [later, earlier] = await notices.listNotifications(cat);
    assert.partialDeepStrictEqual(later, { title: 'Bye VIP', message: 'Your VIP days are over.', type: 'membership.expired', link: '/membership' });
    assert.equal(earlier.title, 'Your trial has ended');
    const audit = await db.one("SELECT meta::text AS meta FROM audit_logs WHERE action='settings.update' ORDER BY created_at DESC LIMIT 1");
    assert.match(audit.meta, /days are over/);

    await updateSettings({ notificationTemplates: [] }, admin);
    await send();
    assert.equal((await newest(cat)).title, 'Your trial has ended');
  });

  await t.test('reading all leaves what came later and what belongs to others', async () => {
    const [dan, eva] = [await addUser('Dan'), await addUser('Eva')];
    const day = (n) => `2026-12-0${n}T00:00:00.000Z`;
    const send = (userId, at) => notices.sendNotice(db, 'payment_submitted', { userId, at });
    await send(dan, day(1));
    await send(dan, day(2));
    await send(eva, day(1));
    await send(dan, day(3));
    await notices.markAllRead(dan, day(2));
    assert.equal(await notices.countUnread(dan), 1);
    assert.equal(await notices.countUnread(eva), 1);
  });

  await t.test('a deleted reading leaves the words of its notices and no way to a missing page', async () => {
    const fay = await addUser('Fay');
    await addReading(fay, 'rd_gone');
    await addReading(fay, 'rd_gone2');
    for (const id of ['rd_gone', 'rd_gone2']) await notifyReportReady(db, id, fay, 'deep_insights');
    await deleteReading('rd_gone', fay);
    const links = (await notices.listNotifications(fay)).map((notice) => notice.link).sort();
    assert.deepEqual(links, ['/readings/rd_gone2#deep-insights', null]);
  });
});

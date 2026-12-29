'use strict';
// What an admin writes to one customer or to all of them, shown under the bell.
const { serverRequire, useServiceDatabase } = require('./support/serviceDatabase');
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const test = require('node:test');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const refused = (status, words) => (err) => err.status === status && words.test(err.message);

dbTest('messages an admin writes', { timeout: 120000 }, async (t) => {
  const { db, addUser, now } = await useServiceDatabase(t, connectionString);
  const messages = serverRequire('./services/adminMessageService');
  const notices = serverRequire('./services/notificationService');
  const { purgeRecords } = serverRequire('./services/retentionService');
  const accountData = serverRequire('./repositories/accountData');
  const admin = { id: 'adm_msg', username: 'writer', role: 'super', isSuper: true };
  const helper = { id: 'adm_help', username: 'helper', role: 'admin', isSuper: false };
  const write = (over = {}) => ({ requestId: randomUUID(), title: 'Closed on Monday', message: 'We are back on Tuesday.', page: 'none', ...over });
  const audits = (action) => db.all('SELECT target,meta::text AS meta FROM audit_logs WHERE action=$1 ORDER BY created_at', [action]);

  const [ann, bea, banned, gone] = [await addUser('Ann'), await addUser('Bea'), await addUser('Banned'), await addUser('Gone')];
  await db.run("UPDATE users SET role='banned_temp' WHERE id=$1", [banned]);
  await accountData.anonymise(db, gone, 'x', now());

  await t.test('a message to everybody reaches each account that can sign in, once', async () => {
    const input = write({ page: 'membership' });
    const sent = await messages.sendToAll(input, admin);
    assert.partialDeepStrictEqual(sent, { audience: 'all', recipients: 2, read_count: 0, title: input.title, sent_by: 'writer', withdrawn_at: null });
    // The same click arriving again, even at the same moment.
    const again = await Promise.all([messages.sendToAll(input, admin), messages.sendToAll(input, admin)]);
    assert.deepEqual(again.map((message) => message.id), [sent.id, sent.id]);
    for (const user of [ann, bea]) {
      const list = await notices.listNotifications(user);
      assert.equal(list.length, 1);
      assert.partialDeepStrictEqual(list[0], { type: 'message', title: input.title, message: input.message, link: '/membership', is_read: false });
    }
    for (const user of [banned, gone]) assert.equal(await notices.countUnread(user), 0);
    const [audit, ...more] = await audits('message.send');
    assert.equal(more.length, 0);
    assert.match(audit.meta, /back on Tuesday/);
  });

  await t.test('a number that was used for other words is refused', async () => {
    const input = write();
    await messages.sendToOne(ann, input, admin);
    await assert.rejects(messages.sendToOne(ann, { ...input, message: 'Other words.' }, admin), refused(409, /already sent/));
    await assert.rejects(messages.sendToOne(bea, input, admin), refused(409, /already sent/));
    await assert.rejects(messages.sendToAll(input, admin), refused(409, /already sent/));
  });

  await t.test('a message to one customer reaches nobody else, and its words stay out of the audit log', async () => {
    const before = await notices.countUnread(bea);
    const sent = await messages.sendToOne(ann, write({ title: 'About your chart', message: 'A private word.' }), admin);
    assert.partialDeepStrictEqual(sent, { audience: 'one', recipients: 1, user_id: ann });
    assert.match(sent.user_email, /^ann/);
    assert.equal((await notices.listNotifications(ann))[0].message, 'A private word.');
    assert.equal(await notices.countUnread(bea), before);
    const audit = (await audits('message.send')).at(-1);
    assert.equal(audit.target, ann);
    assert.doesNotMatch(audit.meta, /private word|About your chart/);
  });

  await t.test('nobody, a banned account and a removed one cannot be written to', async () => {
    await assert.rejects(messages.sendToOne('usr_missing', write(), admin), refused(404, /not found/i));
    await assert.rejects(messages.sendToOne(banned, write(), admin), refused(409, /cannot sign in/));
    await assert.rejects(messages.sendToOne(gone, write(), admin), refused(409, /cannot sign in/));
  });

  await t.test('the list shows who has read it; withdrawing takes it from everybody', async () => {
    const sent = await messages.sendToAll(write({ title: 'A mistake' }), admin);
    const [notice] = await notices.listNotifications(ann);
    await notices.markRead(notice.id, ann);
    const { messages: list, customers, pages } = await messages.listMessages();
    assert.equal(customers, 2);
    assert.partialDeepStrictEqual(list[0], { id: sent.id, recipients: 2, read_count: 1 });
    assert.ok(pages.some((page) => page.key === 'coupons' && page.label));

    const others = (await notices.listNotifications(bea)).length - 1;
    const withdrawn = await messages.withdraw(sent.id, admin);
    assert.ok(withdrawn.withdrawn_at);
    for (const user of [ann, bea]) assert.ok((await notices.listNotifications(user)).every((row) => row.title !== 'A mistake'));
    assert.equal((await notices.listNotifications(bea)).length, others);
    await assert.rejects(messages.withdraw(sent.id, admin), refused(409, /already withdrawn/));
    await assert.rejects(messages.withdraw('msg_missing', admin), refused(404, /not found/i));
    assert.equal((await audits('message.withdraw')).length, 1);
  });

  await t.test('only a super admin writes to everybody, or takes such a message back', async () => {
    await assert.rejects(messages.sendToAll(write(), helper), refused(403, /super admin/i));
    const toAll = await messages.sendToAll(write({ title: 'From the owner' }), admin);
    await assert.rejects(messages.withdraw(toAll.id, helper), refused(403, /super admin/i));
    assert.equal((await notices.listNotifications(bea))[0].title, 'From the owner');
    const toOne = await messages.sendToOne(ann, write(), helper);
    assert.ok((await messages.withdraw(toOne.id, helper)).withdrawn_at);
  });

  await t.test('what was written to one person goes with the account, and old messages go', async () => {
    const mine = 'SELECT COUNT(*)::int AS c FROM admin_messages WHERE user_id=$1';
    assert.ok((await db.one(mine, [ann])).c > 0);
    await accountData.stripToPayments(db, ann);
    assert.equal((await db.one(mine, [ann])).c, 0);

    const kept = await messages.sendToAll(write({ title: 'Recent' }), admin);
    const old = await messages.sendToAll(write({ title: 'Old' }), admin);
    await db.run("UPDATE admin_messages SET sent_at='2020-01-01T00:00:00.000Z' WHERE id=$1", [old.id]);
    await purgeRecords(db);
    const ids = (await messages.listMessages()).messages.map((message) => message.id);
    assert.ok(ids.includes(kept.id) && !ids.includes(old.id));
    // The notice itself has its own period.
    assert.ok((await notices.listNotifications(bea)).some((row) => row.title === 'Old'));
  });
});

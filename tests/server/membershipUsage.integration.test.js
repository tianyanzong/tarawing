'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { useServiceDatabase } = require('./support/serviceDatabase');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const DAY = 24 * 60 * 60 * 1000;
const ago = (iso, days) => new Date(Date.parse(iso) - days * DAY).toISOString();

dbTest('a membership counts as used only for what it gave', { timeout: 120000 }, async (t) => {
  const env = await useServiceDatabase(t, connectionString);
  const { db, now, id } = env;
  const { openDetail, saveOutcome } = serverRequire('./services/readingService');
  const { hintFor } = serverRequire('./services/refundHintService');
  const { saveMembershipSettings } = serverRequire('./services/membershipSettingsService');
  const at = now();
  const free = { discounts: { vip: { detail: 100 } } };

  /** A member who paid two days ago, with an account of this age and one reading. */
  async function member(name, { accountDays, detailed = null, status = 'new' }) {
    const userId = await env.addUser(name);
    await db.run('UPDATE users SET created_at=$1, email_verified_at=$1 WHERE id=$2', [ago(at, accountDays), userId]);
    const orderId = id('ord');
    await db.run(
      `INSERT INTO orders (id,user_id,product_code,amount_cents,status,paid_at,created_at,updated_at)
       VALUES ($1,$2,'membership_vip_monthly',900,'paid',$3,$3,$3)`,
      [orderId, userId, ago(at, 2)],
    );
    await db.run(
      `INSERT INTO memberships (id,user_id,level,source,starts_at,ends_at,order_id,created_at)
       VALUES ($1,$2,'vip','purchase',$3,$4,$5,$3)`,
      [id('mem'), userId, ago(at, 2), ago(at, -28), orderId],
    );
    const readingId = id('rd');
    await db.run(
      `INSERT INTO readings (id,user_id,type,question,status,detailed_report,created_at,updated_at)
       VALUES ($1,$2,'tarot','q',$3,$4,$5,$5)`,
      [readingId, userId, status, detailed, ago(at, 20)],
    );
    const hint = async () => (await hintFor(db, await db.one('SELECT * FROM orders WHERE id=$1', [orderId]))).status;
    return { userId, orderId, readingId, hint };
  }

  await t.test('a report the membership made free is use', async () => {
    await saveMembershipSettings(free, null);
    const who = await member('Free', { accountDays: 60, detailed: 'text' });
    assert.equal(await who.hint(), 'yes');
    await openDetail(who.readingId, who.userId);
    assert.equal(await who.hint(), 'no');
  });

  await t.test('a report that is free for a new account is not', async () => {
    await saveMembershipSettings(free, null);
    const who = await member('New', { accountDays: 5, detailed: 'text' });
    await openDetail(who.readingId, who.userId);
    assert.equal(await who.hint(), 'yes');
  });

  await t.test('a note on an older reading is not', async () => {
    const who = await member('Note', { accountDays: 60, detailed: 'text', status: 'detail_unpaid' });
    await db.run("UPDATE readings SET detail_opened_at=$1, detail_free_by='member' WHERE id=$2", [ago(at, 10), who.readingId]);
    await saveOutcome(who.readingId, who.userId, 'It went well.');
    assert.equal(await who.hint(), 'yes');
  });

  await t.test('a report bought before the membership and published after it is not', async () => {
    const who = await member('Deep', { accountDays: 60 });
    await db.run('UPDATE readings SET deep_insights_report=$1, updated_at=$2 WHERE id=$3', ['text', at, who.readingId]);
    assert.equal(await who.hint(), 'yes');
  });

  await t.test('a report opened before this was recorded is for a person to judge', async () => {
    const who = await member('Old', { accountDays: 60, detailed: 'text', status: 'detail_unpaid' });
    assert.equal(await who.hint(), 'yes', 'nothing happened to it since the payment');
    await db.run('UPDATE readings SET updated_at=$1 WHERE id=$2', [at, who.readingId]);
    assert.equal(await who.hint(), 'check');
  });
});

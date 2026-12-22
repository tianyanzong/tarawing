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
const after = (iso, days) => new Date(Date.parse(iso) + days * DAY).toISOString();

dbTest('trial, renewal and expiry of memberships', { timeout: 120000 }, async (t) => {
  const env = await useServiceDatabase(t, connectionString);
  const { db, now, id } = env;
  const memberships = serverRequire('./services/membershipService');
  const repo = serverRequire('./repositories/memberships');

  const user = await env.addUser('Ana');
  assert.equal(await memberships.levelOf(user), 'normal');
  const before = await memberships.getStatus(user);
  assert.equal(before.level, 'normal');
  assert.equal(before.trialUsed, false);
  assert.equal(before.endsAt, null);

  const trial = await memberships.startTrial(user);
  assert.equal(trial.level, 'advanced');
  assert.equal(trial.source, 'trial');
  const days = (Date.parse(trial.endsAt) - Date.now()) / DAY;
  assert.ok(days > 6.99 && days <= 7, `trial lasts about 7 days, got ${days}`);
  assert.equal(await memberships.levelOf(user), 'advanced');
  assert.equal((await memberships.getStatus(user)).trialUsed, true);
  await assert.rejects(memberships.startTrial(user), (error) => error.status === 400 && /trial has been used/.test(error.message));

  // Two requests together: exactly one trial.
  const racer = await env.addUser('Rae');
  const results = await Promise.allSettled([memberships.startTrial(racer), memberships.startTrial(racer)]);
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(results.find((r) => r.status === 'rejected').reason.status, 400);
  assert.equal((await repo.listForUser(db, racer)).length, 1);

  // Renewing the same level continues from where the last period ends.
  const buyer = await env.addUser('Bo');
  const order = async (code) => {
    const orderId = id('ord');
    await db.run(
      `INSERT INTO orders (id,user_id,product_code,amount_cents,status,created_at,updated_at)
       VALUES ($1,$2,$3,100,'paid',$4,$4)`,
      [orderId, buyer, code, now()],
    );
    return db.one('SELECT * FROM orders WHERE id=$1', [orderId]);
  };
  await db.tx(async (tx) => memberships.grantPurchase(tx, await order('membership_vip_monthly')));
  const first = (await repo.listForUser(db, buyer))[0];
  assert.equal(first.level, 'vip');
  assert.equal(Date.parse(first.ends_at) - Date.parse(first.starts_at), 30 * DAY);
  await db.tx(async (tx) => memberships.grantPurchase(tx, await order('membership_vip_yearly')));
  const rows = (await repo.listForUser(db, buyer)).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  assert.equal(rows.length, 2);
  assert.equal(rows[1].starts_at, rows[0].ends_at);
  assert.equal(Date.parse(rows[1].ends_at) - Date.parse(rows[1].starts_at), 365 * DAY);
  assert.equal(await memberships.levelOf(buyer), 'vip');

  // Expiry: back to normal, told once.
  const expired = await env.addUser('Eve');
  await db.run(
    `INSERT INTO memberships (id,user_id,level,source,starts_at,ends_at,created_at)
     VALUES ($1,$2,'advanced','admin',$3,$4,$3)`,
    [id('mem'), expired, after(now(), -10), after(now(), -1)],
  );
  assert.equal(await memberships.levelOf(expired), 'normal');
  const notices = (userId, type) => db.one(
    'SELECT COUNT(*)::int AS c FROM notifications WHERE user_id=$1 AND type=$2', [userId, type],
  ).then((row) => row.c);
  await memberships.maintain(now());
  await memberships.maintain(now());
  assert.equal(await notices(expired, 'membership.expired'), 1);

  // The trial of `user` ends 7 days from now: a reminder once, an expiry later.
  const future = after(now(), 8);
  await memberships.maintain(after(now(), 1));
  assert.equal(await notices(user, 'membership.reminder'), 0, 'a 7-day trial is not told on its first days');
  await memberships.maintain(after(now(), 5));
  assert.equal(await notices(user, 'membership.reminder'), 1, 'inside the last 2 days of a trial');
  await memberships.maintain(after(now(), 6));
  assert.equal(await notices(user, 'membership.reminder'), 1, 'only once');
  assert.equal(await memberships.levelOf(user), 'advanced');
  await memberships.maintain(future);
  await memberships.maintain(future);
  assert.equal(await notices(user, 'membership.expired'), 1);
  assert.equal(await memberships.levelOf(user, db, future), 'normal');

  // The exact end moment already counts as ended.
  const edge = await env.addUser('Ed');
  const at = now();
  await db.run(
    `INSERT INTO memberships (id,user_id,level,source,starts_at,ends_at,created_at)
     VALUES ($1,$2,'vip','admin',$3,$4,$3)`,
    [id('mem'), edge, after(at, -1), at],
  );
  assert.equal(await memberships.levelOf(edge, db, at), 'normal');

  // Ending one order's period leaves another source of membership alone.
  const mixed = await env.addUser('Mia');
  await memberships.startTrial(mixed);
  const mixedOrder = id('ord');
  await db.run(
    `INSERT INTO orders (id,user_id,product_code,amount_cents,status,created_at,updated_at)
     VALUES ($1,$2,'membership_vip_monthly',100,'paid',$3,$3)`, [mixedOrder, mixed, now()],
  );
  const bought = await db.one('SELECT * FROM orders WHERE id=$1', [mixedOrder]);
  await db.tx((tx) => memberships.grantPurchase(tx, bought));
  assert.equal(await memberships.levelOf(mixed), 'vip');
  const ended = await repo.endByOrder(db, mixedOrder, now());
  assert.equal(ended.rowCount, 1);
  assert.equal(await memberships.levelOf(mixed), 'advanced');
});

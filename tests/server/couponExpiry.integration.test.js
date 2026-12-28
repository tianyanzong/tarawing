'use strict';
// A customer is told in the app, once, that a coupon they can still use is about to end.
const { serverRequire, useServiceDatabase } = require('./support/serviceDatabase');
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const DAY = 24 * 60 * 60 * 1000;
const ADMIN = { id: 'adm_x', username: 'x', isSuper: true, permissions: [] };

dbTest('coupons that are about to end', { timeout: 120000 }, async (t) => {
  const { db, addUser, now } = await useServiceDatabase(t, connectionString);
  const promos = serverRequire('./repositories/promos');
  const { changePromotion } = serverRequire('./services/promotionService');
  const { tellOfEndingCoupons } = serverRequire('./services/couponExpiryService');
  const at = now();
  const inDays = (days) => new Date(Date.parse(at) + days * DAY).toISOString();
  const dayIn = (days) => inDays(days).slice(0, 10);

  /** A coupon of somebody that was given 60 days ago, unless told otherwise. */
  const give = (userId, name, ends, { given = -60, ...more } = {}) => promos.insert(db, {
    id: `prm_${name}`, code: `CODE${name.toUpperCase()}`, kind: 'personal', name, amountOffCents: 500,
    userId, maxUses: 1, startsAt: inDays(given), endsAt: inDays(ends), at: inDays(given), ...more,
  });
  const order = (id, userId, status, more = {}) => db.run(
    `INSERT INTO orders (id,user_id,product_code,amount_cents,status,promo_id,promo_held_until,paid_at,created_at,updated_at)
     VALUES ($1,$2,'consultation',2400,$3,$4,$5,$6,$7,$7)`,
    [id, userId, status, more.promo ?? null, more.heldUntil ?? null, status === 'paid' ? at : null, at],
  );
  const notices = async (userId) => (await db.all(
    "SELECT message FROM notifications WHERE user_id=$1 AND type='coupon' ORDER BY created_at,id", [userId],
  )).map((row) => row.message);

  await t.test('one notice names what ends, and is not repeated', async () => {
    const [one, two] = [await addUser('One'), await addUser('Two')];
    await give(one, 'single', 5);
    await give(one, 'far', 8);
    await give(two, 'first', 3);
    await give(two, 'second', 6, { amountOffCents: null, percentOff: 20 });
    await Promise.all([tellOfEndingCoupons(at), tellOfEndingCoupons(at)]);
    await tellOfEndingCoupons(at);
    assert.deepEqual(await notices(one), [`Your coupon of $5.00 off ends on ${dayIn(5)}. Find it under Coupons in your dashboard.`]);
    assert.deepEqual(await notices(two), [`2 of your coupons end soon, the first on ${dayIn(3)}. Find them under Coupons in your dashboard.`]);
    await tellOfEndingCoupons(inDays(2));
    assert.equal((await notices(one)).length, 2, 'the other coupon has its own notice when its time comes');
  });

  await t.test('nothing is said of a coupon that cannot be used, or was given only just now', async () => {
    const who = await addUser('Quiet');
    await give(who, 'ended', -1);
    await give(who, 'cancelled', 5);
    await promos.endForUser(db, 'prm_cancelled', who, at);
    await give(who, 'later', 5);
    await db.run("UPDATE promo_codes SET starts_at=$1 WHERE id='prm_later'", [inDays(2)]);
    await give(who, 'short', 5, { given: -1 });
    await give(who, 'used', 5);
    await order('ord_used', who, 'paid', { promo: 'prm_used' });
    await give(who, 'kept', 5);
    await order('ord_kept', who, 'pending', { promo: 'prm_kept', heldUntil: inDays(1) });
    // The coupon for a first order is worth nothing to somebody who has bought.
    await give(who, 'welcome', 5, { source: 'welcome' });
    await tellOfEndingCoupons(at);
    assert.deepEqual(await notices(who), []);

    await db.run("UPDATE orders SET promo_held_until=$1 WHERE id='ord_kept'", [inDays(-1)]);
    await tellOfEndingCoupons(at);
    assert.equal((await notices(who)).length, 1, 'an order that was left alone gives the coupon back');
  });

  await t.test('a new customer is told of the welcome coupon', async () => {
    const who = await addUser('Newcomer');
    await give(who, 'hello', 5, { source: 'welcome' });
    await tellOfEndingCoupons(at);
    assert.equal((await notices(who)).length, 1);
  });

  await t.test('a code somebody took is told of, codes without an owner are not, and another end counts anew', async () => {
    const who = await addUser('Partner');
    await give(null, 'nobody', 5, { kind: 'single' });
    await give(who, 'taken', 5, { kind: 'single' });
    await tellOfEndingCoupons(at);
    assert.equal((await notices(who)).length, 1);
    await changePromotion('prm_taken', { endsAt: inDays(40) }, ADMIN);
    await tellOfEndingCoupons(at);
    assert.equal((await notices(who)).length, 1);
    await tellOfEndingCoupons(inDays(35));
    assert.match((await notices(who))[1], new RegExp(dayIn(40)));
  });
});

'use strict';
// Discount codes on orders: who gets the last use, what holds a code, and what gives it back.
const { serverRequire, useServiceDatabase } = require('./support/serviceDatabase');
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const DAY = 24 * 60 * 60 * 1000;
const inDays = (days) => new Date(Date.now() + days * DAY).toISOString();
const ADMIN = { id: 'adm_x', username: 'x', isSuper: true, permissions: [] };
const QR = { id: 'qr1', name: 'Test QR', enabled: true, qrImage: '/api/payment-images/x', order: 1 };

dbTest('discount codes', { timeout: 300000 }, async (t) => {
  const env = await useServiceDatabase(t, connectionString);
  const { db, id } = env;
  await serverRequire('./db/seed/settings').seedSettings(db);
  await db.run("UPDATE settings SET value=jsonb_set(value,'{paymentMethods}',$1::jsonb) WHERE key='site'", [JSON.stringify([QR])]);
  const orders = serverRequire('./services/orderService');
  const promoOrders = serverRequire('./services/promoOrderService');
  const promotions = serverRequire('./services/promotionService');
  const coupons = serverRequire('./services/couponService');
  const payments = serverRequire('./services/paymentVerificationService');
  const { giveDueRewards, getCouponPage, recordInvitation } = serverRequire('./services/referralService');

  const customer = async (name) => {
    const userId = await env.addUser(name);
    await db.run('UPDATE users SET created_at=$1, email_verified_at=$1 WHERE id=$2', [inDays(-60), userId]);
    return userId;
  };
  const reading = async (userId, type = 'tarot') => {
    const readingId = id('rd');
    await db.run(
      `INSERT INTO readings (id,user_id,type,question,status,input_data,result_basic,created_at,updated_at)
       VALUES ($1,$2,$3,'Q','new','{}',$4,$5,$5)`,
      [readingId, userId, type, JSON.stringify({ cards: [{ position: 'Draw', card: { id: 0, name: 'The Fool', meaning: 'm', keywords: [] }, reversed: false }] }), env.now()],
    );
    return readingId;
  };
  const deepOrder = async (userId) => (await orders.createOrder({ readingId: await reading(userId), tier: 'deep_insights' }, userId)).order;
  const plan = async (userId, level = 'advanced', period = 'yearly') => (await orders.createMembershipOrder({ level, period }, userId)).order;
  const row = (orderId) => db.one('SELECT * FROM orders WHERE id=$1', [orderId]);
  const make = (extra = {}) => promotions.createPromotion({
    kind: 'site', name: 'Test', count: 1, minCents: 0, oncePerUser: false, showAtCheckout: false, amountOffCents: 500, ...extra,
  }, ADMIN);
  const submit = (orderId, userId) => orders.submitPayment(orderId, userId, { paymentMethodId: 'qr1' });
  const pay = async (orderId, userId) => { await submit(orderId, userId); await payments.verifyPayment(orderId, ADMIN); };
  const refuses = (promise, code) => assert.rejects(promise, (err) => { assert.equal(err.details?.code, code, err.message); return true; });

  await t.test('takes five dollars off the list price, and the order can be opened again with it', async () => {
    const who = await customer('Five');
    const order = await deepOrder(who);
    await make({ code: 'XMAS5' });
    const priced = await promoOrders.applyCode(order.id, who, { code: ' xmas5 ' });
    assert.deepEqual([priced.amount_cents, priced.list_price_cents, priced.discount_percent, priced.promo_code], [2400, 2900, 0, 'XMAS5']);
    const { reading_id: readingId } = await row(order.id);
    const reopened = await orders.createOrder({ readingId, tier: 'deep_insights' }, who);
    assert.deepEqual([reopened.order.id, reopened.order.amount_cents], [order.id, 2400]);
    const plain = await promoOrders.removeCode(order.id, who);
    assert.deepEqual([plain.amount_cents, plain.promo_code], [2900, null]);
  });

  await t.test('the last use goes to one of two people who ask together', async () => {
    await make({ code: 'LAST', maxUses: 1 });
    const people = await Promise.all([customer('A'), customer('B'), customer('C')]);
    const made = await Promise.all(people.map(deepOrder));
    const results = await Promise.allSettled(made.map((order, index) => promoOrders.applyCode(order.id, people[index], { code: 'LAST' })));
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    for (const lost of results.filter((r) => r.status === 'rejected')) assert.equal(lost.reason.details.code, 'PROMO_USED_UP');
    // An order that was left alone gives the use back a day later.
    await db.run("UPDATE orders SET promo_held_until=$1 WHERE promo_code='LAST'", [inDays(-1)]);
    const loser = results.findIndex((r) => r.status === 'rejected');
    assert.equal((await promoOrders.applyCode(made[loser].id, people[loser], { code: 'LAST' })).amount_cents, 2400);
    // Whoever left it is told of the new price before anything is paid.
    const winner = results.findIndex((r) => r.status === 'fulfilled');
    await refuses(submit(made[winner].id, people[winner]), 'PRICE_CHANGED');
    const changed = await row(made[winner].id);
    assert.deepEqual([changed.status, changed.amount_cents, changed.promo_id], ['pending', 2900, null]);
    assert.equal((await submit(made[winner].id, people[winner])).amount_cents, 2900);
  });

  await t.test('a code for one person belongs to the first who uses it, and moves between their orders', async () => {
    const promotion = await make({ kind: 'single', count: 2, name: 'Partners', amountOffCents: undefined, percentOff: 50 });
    const [first, second] = await promotions.listCodes(promotion.id);
    const [ann, bob] = [await customer('Ann'), await customer('Bob')];
    const one = await deepOrder(ann);
    const two = await deepOrder(ann);
    assert.equal((await promoOrders.applyCode(one.id, ann, { code: first.code })).amount_cents, 1450);
    assert.equal((await promoOrders.applyCode(two.id, ann, { code: first.code })).amount_cents, 1450);
    assert.deepEqual([(await row(one.id)).amount_cents, (await row(one.id)).promo_id], [2900, null], 'the first order has its own price again');
    await refuses(promoOrders.applyCode((await deepOrder(bob)).id, bob, { code: first.code }), 'PROMO_UNKNOWN');
    await assert.rejects(coupons.addCode(bob, { code: first.code }), { status: 404 });
    assert.equal((await coupons.addCode(bob, { code: second.code }))[0].state, 'running');
    await pay(two.id, ann);
    await refuses(promoOrders.applyCode(one.id, ann, { code: first.code }), 'PROMO_USED_UP');
    assert.equal((await coupons.listCoupons(ann))[0].state, 'used');
    assert.deepEqual((await promotions.listCodes(promotion.id)).filter((c) => c.used).map((c) => c.code), [first.code]);
  });

  await t.test('two orders of one person asking together never both get their one coupon', async () => {
    const who = await customer('Twice');
    await coupons.giveByAdmin(who, { name: 'Thanks', amountOffCents: 500, minCents: 0 }, ADMIN);
    const [{ code }] = await coupons.listCoupons(who);
    const [one, two] = [await deepOrder(who), await deepOrder(who)];
    await Promise.allSettled([one, two].map((order) => promoOrders.applyCode(order.id, who, { code })));
    const amounts = [(await row(one.id)).amount_cents, (await row(two.id)).amount_cents].sort();
    assert.deepEqual(amounts, [2400, 2900]);
  });

  await t.test('the member price stands when it is lower', async () => {
    const vip = await customer('Vip');
    await db.run(
      "INSERT INTO memberships (id,user_id,level,source,starts_at,ends_at,created_at) VALUES ($1,$2,'vip','admin',$3,$4,$3)",
      [id('mem'), vip, inDays(-1), inDays(30)],
    );
    const order = await deepOrder(vip);
    await refuses(promoOrders.applyCode(order.id, vip, { code: 'XMAS5' }), 'PROMO_NO_GAIN');
    const kept = await row(order.id);
    assert.deepEqual([kept.amount_cents, kept.discount_percent, kept.promo_id], [1450, 50, null]);
  });

  await t.test('an ended or paused promotion stops, but an order that shows its price keeps it', async () => {
    const who = await customer('Late');
    const promotion = await make({ code: 'SHORT', endsAt: inDays(1) });
    const [kept, late] = [await deepOrder(who), await deepOrder(who)];
    await promoOrders.applyCode(kept.id, who, { code: 'SHORT' });
    await promotions.changePromotion(promotion.id, { status: 'paused' }, ADMIN);
    await refuses(promoOrders.applyCode(late.id, who, { code: 'SHORT' }), 'PROMO_ENDED');
    await promotions.changePromotion(promotion.id, { status: 'active' }, ADMIN);
    // Its time runs out by itself: nothing has to run for it.
    await db.run("UPDATE promo_codes SET ends_at=$1 WHERE code='SHORT'", [inDays(-0.001)]);
    await refuses(promoOrders.applyCode(late.id, who, { code: 'SHORT' }), 'PROMO_ENDED');
    assert.equal((await orders.createOrder({ readingId: (await row(kept.id)).reading_id, tier: 'deep_insights' }, who)).order.amount_cents, 2400);
    assert.equal((await submit(kept.id, who)).amount_cents, 2400);
    await payments.rejectPayment(kept.id, ADMIN, 'Not received');
    assert.equal((await submit(kept.id, who)).amount_cents, 2400, 'it can be submitted again at the same price');
    await payments.verifyPayment(kept.id, ADMIN);
    await assert.rejects(promoOrders.removeCode(kept.id, who), { status: 409 });
    await promotions.changePromotion(promotion.id, { status: 'ended' }, ADMIN);
    await assert.rejects(promotions.changePromotion(promotion.id, { status: 'active' }, ADMIN), { status: 409 });
  });

  await t.test('three months unless told otherwise', async () => {
    const promotion = await make({ name: 'Default end' });
    const days = (Date.parse(promotion.ends_at) - Date.now()) / DAY;
    assert.ok(days > 88 && days < 93, String(days));
    await assert.rejects(make({ endsAt: inDays(-1) }), { status: 400 });
    await assert.rejects(make({ startsAt: inDays(5), endsAt: inDays(4) }), { status: 400 });
    await assert.rejects(make({ code: 'xmas5' }), { status: 409 });
  });

  await t.test('an order a code makes free is confirmed, never submitted, and paid once', async () => {
    const who = await customer('Free');
    await make({ code: 'GIFT100', amountOffCents: undefined, percentOff: 100 });
    const order = await plan(who, 'advanced', 'monthly');
    await assert.rejects(promoOrders.confirmFree(order.id, who), { status: 400 });
    assert.equal((await promoOrders.applyCode(order.id, who, { code: 'GIFT100' })).amount_cents, 0);
    await assert.rejects(submit(order.id, who), { status: 400 });
    const both = await Promise.allSettled([promoOrders.confirmFree(order.id, who), promoOrders.confirmFree(order.id, who)]);
    assert.ok(both.some((r) => r.status === 'fulfilled'));
    const paid = await row(order.id);
    assert.deepEqual([paid.status, paid.amount_cents, paid.channel], ['paid', 0, 'promo:free']);
    assert.equal((await db.one('SELECT COUNT(*)::int AS c FROM memberships WHERE user_id=$1', [who])).c, 1);
  });

  await t.test('taking the code off while confirming never gives the product away', async () => {
    for (let round = 0; round < 4; round += 1) {
      const who = await customer('Race');
      const order = await deepOrder(who);
      await promoOrders.applyCode(order.id, who, { code: 'GIFT100' });
      await Promise.allSettled([promoOrders.confirmFree(order.id, who), promoOrders.removeCode(order.id, who)]);
      const after = await row(order.id);
      assert.ok((after.status === 'paid' && after.amount_cents === 0) || (after.status === 'pending' && after.amount_cents === 2900), JSON.stringify(after));
    }
  });

  await t.test('a refund gives the use back, and the results tell money from refunds', async () => {
    const [ann, bob] = [await customer('Kept'), await customer('Back')];
    await make({ code: 'REDBOOK', name: 'Red', channel: 'Xiaohongshu', maxUses: 2 });
    await make({ code: 'TIKTOK', name: 'Tik', channel: 'TikTok' });
    const [one, two, test, tik] = [await deepOrder(ann), await deepOrder(bob), await deepOrder(ann), await deepOrder(bob)];
    for (const [order, who] of [[one, ann], [two, bob]]) { await promoOrders.applyCode(order.id, who, { code: 'REDBOOK' }); await pay(order.id, who); }
    await refuses(promoOrders.applyCode(test.id, ann, { code: 'REDBOOK' }), 'PROMO_USED_UP');
    await payments.refundPayment(two.id, ADMIN);
    await promoOrders.applyCode(test.id, ann, { code: 'REDBOOK' });
    await db.run("UPDATE orders SET status='paid', paid_at=$1, channel='stripe', livemode=false WHERE id=$2", [env.now(), test.id]);
    await promoOrders.applyCode(tik.id, bob, { code: 'TIKTOK' });
    await pay(tik.id, bob);
    const { channels, promotions: byPromotion } = await promotions.getResultsFor(ADMIN, { days: 30 });
    const red = channels.find((c) => c.channel === 'Xiaohongshu');
    assert.deepEqual(
      [red.paid_orders, red.received_cents, red.discount_cents, red.refunded_orders, red.refunded_cents], [1, 2400, 500, 1, 2400],
      'the test payment is left out',
    );
    assert.equal(channels.find((c) => c.channel === 'TikTok').received_cents, 2400);
    assert.ok(byPromotion.some((p) => p.name === 'Red'));
    const blind = await promotions.getResultsFor({ isSuper: false, permissions: ['settings'] }, { days: 30 });
    assert.equal(JSON.stringify(blind).includes('cents'), false);
    assert.equal(blind.channels.find((c) => c.channel === 'Xiaohongshu').paid_orders, 1);
  });

  await t.test('the coupon for new customers is for the first order they pay', async () => {
    const who = await customer('Fresh');
    await db.tx((tx) => coupons.giveWelcome(tx, who, env.now()));
    const [{ code }] = await coupons.listCoupons(who);
    const [one, two] = [await deepOrder(who), await deepOrder(who)];
    const { offers } = await promoOrders.getOffers(one.id, who);
    assert.deepEqual(offers.map((o) => [o.code, o.price_cents, o.own]), [[code, 2400, true]]);
    await pay(one.id, who);
    await refuses(promoOrders.applyCode(two.id, who, { code }), 'PROMO_FIRST_ORDER');
    assert.deepEqual((await promoOrders.getOffers(two.id, who)).offers, []);
  });

  await t.test('checkout shows the public codes that help, and the list price a card renews at', async () => {
    const who = await customer('Shop');
    await make({ code: 'SHOWN', showAtCheckout: true, products: ['membership'] });
    const order = await plan(who);
    const shown = await promoOrders.getOffers(order.id, who);
    assert.deepEqual(shown.offers.map((o) => [o.code, o.price_cents]), [['SHOWN', 9400]]);
    assert.equal(shown.order.list_price_cents, 9900);
    const deep = await promoOrders.getOffers((await deepOrder(who)).id, who);
    assert.deepEqual(deep.offers, []);
    await assert.rejects(promoOrders.getOffers(order.id, await customer('Nosy')), { status: 404 });
  });

  await t.test('an inviter is rewarded once, seven days after the first real payment of the friend', async () => {
    const inviter = await customer('Inviter');
    const invite = (await getCouponPage(inviter)).invite.code;
    const friend = async (name) => {
      const userId = await customer(name);
      await db.tx((tx) => recordInvitation(tx, { friendId: userId, invite: invite.toLowerCase(), at: env.now() }));
      return userId;
    };
    const paidDaysAgo = async (userId, days, extra = '') => {
      const orderId = (await deepOrder(userId)).id;
      await db.run(`UPDATE orders SET status='paid', paid_at=$1 ${extra} WHERE id=$2`, [inDays(-days), orderId]);
      return orderId;
    };
    const [good, early, refunded, asked, free, card] = await Promise.all(['Good', 'Early', 'Refunded', 'Asked', 'Free0', 'CardTest'].map(friend));
    await paidDaysAgo(good, 8);
    await paidDaysAgo(early, 6);
    await db.run("UPDATE orders SET status='refunded' WHERE id=$1", [await paidDaysAgo(refunded, 8)]);
    const { insertRequest } = serverRequire('./repositories/refundRequests');
    await insertRequest(db, { id: id('rfr'), orderId: await paidDaysAgo(asked, 8), userId: asked, reason: null, hint: { status: 'yes', reason: 'x' }, at: env.now() });
    await paidDaysAgo(free, 8, ', amount_cents=0');
    await paidDaysAgo(card, 8, ", channel='stripe', livemode=false");

    const given = await Promise.all([giveDueRewards(), giveDueRewards()]);
    assert.equal(given[0] + given[1], 1);
    const page = await getCouponPage(inviter);
    assert.deepEqual(page.coupons.map((c) => [c.source, c.amount_off_cents, c.state]), [['referral', 500, 'running']]);
    assert.deepEqual([page.invite.joined, page.invite.rewarded], [6, 1]);
    assert.equal(JSON.stringify(page.invite).includes(good), false, 'the inviter is not told who it was');
    assert.equal(await giveDueRewards(inDays(2)), 1, 'the early one, two days later');
    assert.equal(await giveDueRewards(inDays(2)), 0);

    // The yearly limit.
    await promotions.savePromotionSettings({ ...(await promotions.getPromotionSettings()), referral: { enabled: true, amountOffCents: 500, minCents: 0, validMonths: 3, yearlyLimit: 3 } }, ADMIN);
    for (const name of ['More1', 'More2']) await paidDaysAgo(await friend(name), 9);
    assert.equal(await giveDueRewards(inDays(2)), 1);
    assert.equal((await db.one("SELECT COUNT(*)::int AS c FROM referrals WHERE status='over_limit'")).c, 1);
  });

  await t.test('nobody invites themselves, and an unknown invitation stops nothing', async () => {
    const who = await customer('Selfie');
    const { code } = (await getCouponPage(who)).invite;
    await db.tx((tx) => recordInvitation(tx, { friendId: who, invite: code, at: env.now() }));
    await db.tx((tx) => recordInvitation(tx, { friendId: who, invite: 'NOBODY', at: env.now() }));
    assert.equal(await db.one('SELECT 1 FROM referrals WHERE friend_id=$1', [who]), null);
  });

  await t.test('old codes are removed unless an order names them', async () => {
    const { purgeRecords } = serverRequire('./services/retentionService');
    await make({ code: 'OLDONE' });
    await db.run("UPDATE promo_codes SET ends_at=$1 WHERE code IN ('OLDONE','REDBOOK')", [inDays(-731)]);
    await purgeRecords();
    const left = (await db.all("SELECT code FROM promo_codes WHERE code IN ('OLDONE','REDBOOK')")).map((r) => r.code);
    assert.deepEqual(left, ['REDBOOK']);
  });
});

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

dbTest('a member sees their periods, card renewals skip the ending notice, and admins see the numbers', { timeout: 120000 }, async (t) => {
  const env = await useServiceDatabase(t, connectionString);
  const { db, now, id } = env;
  const memberships = serverRequire('./services/membershipService');
  const notices = (userId, type) => db.one(
    'SELECT message FROM notifications WHERE user_id=$1 AND type=$2', [userId, type],
  );
  const addOrder = async (userId, code, { subscription = null, cents = 899, at = now() } = {}) => {
    const orderId = id('ord');
    await db.run(
      `INSERT INTO orders (id,user_id,product_code,amount_cents,status,paid_at,stripe_subscription_id,created_at,updated_at)
       VALUES ($1,$2,$3,$4,'paid',$5,$6,$5,$5)`,
      [orderId, userId, code, cents, at, subscription],
    );
    return db.one('SELECT * FROM orders WHERE id=$1', [orderId]);
  };

  // A trial, then a purchase paid by card: both show, the purchase is the one that renews itself.
  const card = await env.addUser('Cam');
  await memberships.startTrial(card);
  await db.tx(async (tx) => memberships.grantPurchase(tx, await addOrder(card, 'membership_vip_monthly', { subscription: 'sub_1' })));
  const status = await memberships.getStatus(card);
  assert.equal(status.periods.length, 2);
  assert.deepEqual(status.periods.map((p) => p.source).sort(), ['purchase', 'trial']);
  const current = status.periods.filter((p) => p.current);
  assert.equal(current.length, 1);
  assert.equal(current[0].level, 'vip');
  assert.equal(current[0].cardRenewal, true);
  assert.equal(status.autoRenews, true);

  // A manual-payment member gets no automatic renewal, and is told to renew.
  const manual = await env.addUser('Max');
  await db.tx(async (tx) => memberships.grantPurchase(tx, await addOrder(manual, 'membership_advanced_monthly')));
  assert.equal((await memberships.getStatus(manual)).autoRenews, false);

  // Reminders: the trial and the manual member are told; the card subscriber is not.
  const trialOnly = await env.addUser('Tia');
  await memberships.startTrial(trialOnly);
  assert.equal((await memberships.getStatus(trialOnly)).trialDaysLeft, 7);
  assert.equal((await memberships.getStatus(manual)).trialDaysLeft, null);
  // A 7-day trial is not near its end after a day (that told people at the start), but is after 5.
  await memberships.maintain(after(now(), 1));
  assert.equal(await notices(trialOnly, 'membership.reminder'), null, 'no reminder on the first days of a trial');
  assert.equal((await memberships.getStatus(trialOnly)).trialDaysLeft, 7);
  await memberships.maintain(after(now(), 5));
  assert.match((await notices(trialOnly, 'membership.reminder')).message, /trial ends on .* Choose a plan/);
  // A monthly period is near its end after 25 days.
  await memberships.maintain(after(now(), 25));
  assert.match((await notices(manual, 'membership.reminder')).message, /membership ends on .* Renew to keep it/);
  assert.equal(await notices(card, 'membership.reminder'), null, 'a card subscription renews itself');

  // What the admin sees.
  await addOrder(manual, 'detail_tarot', { cents: 299 });
  await addOrder(manual, 'detail_tarot', { cents: 0 });
  const overview = await memberships.getOverview();
  assert.deepEqual(overview.members, { advanced: 2, vip: 1 });
  assert.equal(overview.activeTrials, 2);
  assert.equal(overview.trialsStarted30Days, 2);
  assert.equal(overview.trialBuyers, 1, 'only Cam bought after a trial');
  assert.deepEqual(overview.last30Days.membership, { orders: 2, cents: 1798 });
  assert.deepEqual(overview.last30Days.detail, { orders: 1, cents: 299 }, 'free orders are not counted');
  assert.deepEqual(overview.last30Days.deepInsights, { orders: 0, cents: 0 });
  // Amounts are for those who handle orders, as on the overview.
  const settingsAdmin = { isSuper: false, permissions: ['settings'] };
  const seen = await memberships.getOverviewFor(settingsAdmin);
  assert.deepEqual(seen.last30Days, {
    membership: { orders: 2 }, detail: { orders: 1 }, deepInsights: { orders: 0 }, consultation: { orders: 0 },
  });
  assert.deepEqual(seen.members, overview.members);
  for (const admin of [{ isSuper: true, permissions: [] }, { isSuper: false, permissions: ['settings', 'orders'] }]) {
    assert.equal((await memberships.getOverviewFor(admin)).last30Days.membership.cents, 1798);
  }
  const trials = Object.fromEntries(overview.recentTrials.map((trial) => [trial.name, trial]));
  assert.equal(overview.recentTrials.length, 2);
  assert.equal(trials.Cam.bought, true);
  assert.equal(trials.Tia.bought, false);
  assert.equal(trials.Tia.running, true);
  assert.ok(trials.Tia.email, 'the admin sees which account it was');

  // When a trial ends the notice says so and 
  await memberships.maintain(after(now(), 8));
  assert.match((await notices(trialOnly, 'membership.expired')).message, /trial has ended\. You are back on the Normal level/);
});

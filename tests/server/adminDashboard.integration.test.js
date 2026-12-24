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

dbTest('the dashboard counts each window, lists consultations as waiting and shows setup without secrets', { timeout: 120000 }, async (t) => {
  const env = await useServiceDatabase(t, connectionString);
  const { db, now, id } = env;
  const overview = serverRequire('./services/adminOverviewService');
  const consultations = serverRequire('./repositories/consultations');
  const memberships = serverRequire('./services/membershipService');
  const at = now();
  const paid = async (userId, cents, paidAt) => db.run(
    `INSERT INTO orders (id,user_id,product_code,amount_cents,status,paid_at,created_at,updated_at)
     VALUES ($1,$2,'detail_tarot',$3,'paid',$4,$4,$4)`,
    [id('ord'), userId, cents, paidAt],
  );

  const buyer = await env.addUser('Bea');
  await paid(buyer, 299, at);
  await paid(buyer, 500, ago(at, 3));
  await paid(buyer, 1000, ago(at, 20));
  await paid(buyer, 4000, ago(at, 60));
  await consultations.insertConsultation(db, { id: id('con'), userId: buyer, name: 'Bea', contact: 'b@x.test', question: 'When?', at });
  await consultations.insertConsultation(db, {
    id: id('con'), userId: buyer, name: 'Bea', contact: 'b@x.test', question: 'Unpaid', status: 'awaiting_payment', at,
  });
  await memberships.startTrial(buyer);

  const site = {
    paymentMethods: [{ id: 'pm1', name: 'Bank', enabled: true, order: 0 }, { id: 'pm2', name: 'Off', enabled: false, order: 1 }],
    aiMechanism: { endpoints: [{ id: 'a', enabled: true, apiKeyEncrypted: 'SECRET-CIPHERTEXT' }, { id: 'b', enabled: true }] },
  };
  await db.run(
    "INSERT INTO settings (key,value,updated_at) VALUES ('site',$1,$2) ON CONFLICT (key) DO UPDATE SET value=$1, updated_at=$2",
    [JSON.stringify(site), at],
  );

  const stats = await overview.getStats(now());
  const setup = await overview.getSetup();
  assert.equal(stats.periods.last24Hours.paidOrders, 1);
  assert.equal(stats.periods.last24Hours.revenueCents, 299);
  assert.equal(stats.periods.last7Days.revenueCents, 799);
  assert.equal(stats.periods.last30Days.revenueCents, 1799);
  assert.equal(stats.periods.last30Days.paidOrders, 3);
  assert.equal(stats.periods.last24Hours.users, 1);
  assert.equal(stats.revenueCents, 5799, 'the all-time total is unchanged');

  // Money is for those who handle orders; the counts are for every admin.
  const cents = (value) => JSON.stringify(value).match(/cents/gi) || [];
  const helper = (permissions) => ({ id: 'adm_h', isSuper: false, permissions });
  const seen = await overview.getStatsFor(helper(['content']));
  assert.deepEqual(cents(seen), []);
  assert.equal(seen.periods.last30Days.paidOrders, 3);
  assert.equal(seen.trend.length, 30);
  assert.equal((await overview.getStatsFor(helper(['orders']))).revenueCents, 5799);
  assert.equal((await overview.getStatsFor({ isSuper: true, permissions: [] })).trend.at(-1).revenueCents, 299);
  const [both, without] = await Promise.all([overview.getStatsFor(helper(['orders'])), overview.getStatsFor(helper([]))]);
  assert.equal(both.revenueCents, 5799, 'asking together changes nothing for the other');
  assert.deepEqual(cents(without), []);

  assert.equal(stats.waiting.consultationsToAnswer, 1, 'an unpaid consultation is not waiting for an answer');
  assert.ok(stats.waiting.oldestConsultationAt);
  assert.deepEqual(stats.members, { advanced: 1, vip: 0, activeTrials: 1 });
  assert.equal(setup.paymentMethods, 1);
  assert.equal(setup.aiProviders, 1, 'a provider without a key does not count');
  assert.equal(setup.email, false);
  assert.equal(setup.stripe.ready, false);
  assert.equal(setup.consultationsOpen, false);
  assert.ok(!JSON.stringify({ stats, setup }).includes('SECRET-CIPHERTEXT'));
});

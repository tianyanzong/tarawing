'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);

const assert = require('node:assert/strict');
const test = require('node:test');
const {
  LEVELS, PERIODS, discountedCents, defaultMembershipSettings, planPrice, productKeys,
  settingsFromApi, settingsToApi,
} = serverRequire('./domain/membership');
const { S } = serverRequire('./schemas');

test('discounted prices round up to the cent and stay within 0 and the base', () => {
  assert.equal(discountedCents(999, 40), 600);
  assert.equal(discountedCents(999, 100), 0);
  assert.equal(discountedCents(0, 50), 0);
  assert.equal(discountedCents(2900, 0), 2900);
  assert.throws(() => discountedCents(999, -1));
  assert.throws(() => discountedCents(999, 101));
  assert.throws(() => discountedCents(999, 12.5));
});

test('the domain list of categories matches the data one', () => {
  assert.deepEqual(serverRequire('./domain/membership').CATEGORIES, serverRequire('./domain/readingTypes').CATEGORIES);
});

test('products and default settings', () => {
  assert.deepEqual(LEVELS, ['normal', 'advanced', 'vip']);
  assert.deepEqual(PERIODS, ['monthly', 'yearly']);
  const keys = productKeys();
  assert.equal(keys.length, 10);
  assert.ok(keys.includes('consultation'));
  assert.ok(keys.includes('deep_insights_forecast'));
  const defaults = defaultMembershipSettings();
  const dear = ['consultation', 'deep_insights_personal', 'deep_insights_forecast', 'deep_insights_relationship'];
  for (const key of keys) {
    assert.equal(defaults.discounts.vip[key], key === 'detail' ? 100 : dear.includes(key) ? 20 : 50, key);
    assert.equal(defaults.discounts.advanced[key], key === 'detail' ? 40 : dear.includes(key) ? 10 : 25, key);
  }
  // A month of membership and one order never cost less than the order alone.
  const { DEFAULT_PRICING } = serverRequire('./db/seed/prices');
  const listed = [['consultation', defaults.consultationCents]];
  for (const [category, { detail, deepInsights }] of Object.entries(DEFAULT_PRICING)) {
    listed.push(['detail', detail], [`deep_insights_${category}`, deepInsights]);
  }
  for (const level of ['advanced', 'vip']) {
    for (const [key, cents] of listed) {
      const asMember = discountedCents(cents, defaults.discounts[level][key]) + planPrice(defaults, level, 'monthly');
      assert.ok(asMember >= cents, `${level} for a month to buy one ${key} at ${cents}`);
    }
  }
  assert.equal(planPrice(defaults, 'vip', 'yearly'), 19900);
  assert.equal(planPrice(defaults, 'advanced', 'monthly'), 900);
  assert.equal(defaults.consultationCents, 8900);
  assert.equal(defaults.trialDays, 7);
  assert.equal(defaults.detailFreeDays, 7);
  assert.equal(defaults.trialLevel, 'advanced');
  assert.throws(() => planPrice(defaults, 'normal', 'yearly'));
});

test('the settings schema accepts the defaults and refuses unknown products or bad numbers', () => {
  const defaults = settingsToApi(defaultMembershipSettings());
  assert.ok(S.membershipSettings.safeParse(defaults).success);
  assert.deepEqual(settingsFromApi(S.membershipSettings.parse(defaults)), defaultMembershipSettings());
  const unknown = structuredClone(defaults);
  unknown.discounts.push({ product: 'deep_insights_nothing', advanced: 10, vip: 10 });
  assert.equal(S.membershipSettings.safeParse(unknown).success, false);
  const twice = structuredClone(defaults);
  twice.discounts.push({ ...twice.discounts[0] });
  assert.equal(S.membershipSettings.safeParse(twice).success, false);
  const over = structuredClone(defaults);
  over.discounts[0].vip = 101;
  assert.equal(S.membershipSettings.safeParse(over).success, false);
  const dear = structuredClone(defaults);
  dear.plans.vip.yearlyCents = 10_000_01;
  assert.equal(S.membershipSettings.safeParse(dear).success, false);
  const fractional = structuredClone(defaults);
  fractional.consultationCents = 10.5;
  assert.equal(S.membershipSettings.safeParse(fractional).success, false);
});

test('missing or partial stored settings are filled from the defaults', () => {
  const { getMembershipSettings } = serverRequire('./services/membershipSettingsService');
  const calls = [];
  const database = {
    one: async (sql) => { calls.push(sql); return null; },
  };
  return getMembershipSettings(database).then((settings) => {
    assert.deepEqual(settings, defaultMembershipSettings());
    assert.match(calls[0], /key='membership'/);
  });
});

test('a partly stored row keeps what is stored and fills the rest', async () => {
  const { getMembershipSettings } = serverRequire('./services/membershipSettingsService');
  const database = { one: async () => ({ value: { plans: { vip: { yearlyCents: 1 } }, discounts: { vip: { consultation: 100 } } } }) };
  const settings = await getMembershipSettings(database);
  assert.equal(settings.plans.vip.yearlyCents, 1);
  assert.equal(settings.plans.vip.monthlyCents, 1900);
  assert.equal(settings.discounts.vip.consultation, 100);
  assert.equal(settings.discounts.vip.deep_insights_tarot, 50);
});

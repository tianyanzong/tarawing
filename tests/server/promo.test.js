'use strict';
// What a discount code takes off, and when it is refused.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const assert = require('node:assert/strict');
const test = require('node:test');
const promo = serverRequire('./domain/promo');

const AT = '2026-12-27T00:00:00.000Z';
const code = (extra = {}) => ({
  kind: 'site', source: 'admin', status: 'active', percent_off: null, amount_off_cents: 500, min_cents: 0, products: null,
  user_id: null, max_uses: null, once_per_user: false, starts_at: '2026-12-01T00:00:00.000Z', ends_at: '2026-12-31T00:00:00.000Z', ...extra,
});
const facts = (extra = {}) => ({
  userId: 'u1', kind: 'deep_insights', listCents: 2900, regularCents: 2900, liveUses: 0, userUses: 0, firstOrder: true, at: AT, ...extra,
});
const refused = (promoExtra, factsExtra) => promo.promoRefusal(code(promoExtra), facts(factsExtra))?.reason ?? null;

test('a code takes its amount or percentage off the list price', () => {
  assert.equal(promo.promoPrice(code(), 900), 400);
  assert.equal(promo.promoPrice(code({ percent_off: 20, amount_off_cents: null }), 2900), 2320);
  assert.equal(promo.promoPrice(code({ percent_off: 33, amount_off_cents: null }), 999), 670, 'rounds up to the cent');
});

test('the price never goes below nothing, and one no card can take becomes nothing', () => {
  assert.equal(promo.promoPrice(code({ amount_off_cents: 2000 }), 900), 0);
  assert.equal(promo.promoPrice(code({ amount_off_cents: 851 }), 900), 0, '49 cents');
  assert.equal(promo.promoPrice(code({ amount_off_cents: 850 }), 900), 50);
});

test('a code works from its start until its end', () => {
  assert.equal(refused(), null);
  assert.equal(refused({ starts_at: '2026-12-27T00:00:01.000Z' }), 'not_started');
  assert.equal(refused({ ends_at: AT }), 'ended');
  assert.equal(refused({ status: 'paused' }), 'ended');
  assert.equal(refused({ status: 'ended' }), 'ended');
});

test('the coupon of somebody else looks like a code that does not exist', () => {
  assert.equal(refused({ kind: 'personal', user_id: 'u2' }), 'unknown');
  assert.equal(refused({ kind: 'single', user_id: 'u2' }), 'unknown');
  assert.equal(refused({ kind: 'single' }), null, 'nobody has it yet');
  assert.equal(promo.promoRefusal(null, facts()).message, promo.promoRefusal(code({ user_id: 'u2' }), facts()).message);
});

test('limits, products and the least price', () => {
  assert.equal(refused({ products: ['membership'] }), 'product');
  assert.equal(refused({ products: ['membership', 'deep_insights'] }), null);
  assert.equal(refused({ min_cents: 2901 }), 'minimum');
  assert.equal(refused({ min_cents: 2900 }, { regularCents: 2500 }), null, 'counted from the list price');
  assert.equal(refused({ max_uses: 3 }, { liveUses: 3 }), 'used_up');
  assert.equal(refused({ max_uses: 3 }, { liveUses: 2 }), null);
  assert.equal(refused({ once_per_user: true }, { userUses: 1 }), 'used');
});

test('the lower of the member price and the code counts, never both', () => {
  assert.equal(refused({}, { regularCents: 1450 }), 'no_gain');
  assert.equal(refused({}, { regularCents: 2400 }), 'no_gain', 'the same price is no gain');
  assert.equal(refused({}, { regularCents: 2401 }), null);
});

test('a new-customer coupon is for the first order', () => {
  assert.equal(refused({ source: 'welcome', kind: 'personal', user_id: 'u1' }, { firstOrder: false }), 'first_order');
  assert.equal(refused({ source: 'referral', kind: 'personal', user_id: 'u1' }, { firstOrder: false }), null);
});

test('kinds of product', () => {
  const kinds = ['detail_tarot', 'deep_insights_tarot', 'deep_insights_personal', 'consultation', 'membership_vip_yearly'];
  assert.deepEqual(kinds.map(promo.productKindOf), ['detail', 'deep_insights', 'personal', 'consultation', 'membership']);
});

test('codes are read as people type them, and made without look-alikes', () => {
  assert.equal(promo.normaliseCode('  xmas 5 '), 'XMAS5');
  const made = Array.from({ length: 200 }, () => promo.newCode());
  assert.equal(new Set(made).size, 200);
  for (const one of made) assert.match(one, /^[A-HJ-NP-Z2-9]{10}$/);
});

test('three months, and the last day of a shorter month', () => {
  assert.equal(promo.monthsLater('2026-12-27T10:00:00.000Z', 3), '2027-03-27T10:00:00.000Z');
  assert.equal(promo.monthsLater('2026-11-30T10:00:00.000Z', 3), '2027-02-28T10:00:00.000Z');
});

test('five dollars for both, a hundred rewards a year', () => {
  const { welcome, referral } = promo.defaultPromotionSettings();
  assert.deepEqual([welcome.amountOffCents, welcome.validMonths, referral.amountOffCents, referral.yearlyLimit], [500, 3, 500, 100]);
});

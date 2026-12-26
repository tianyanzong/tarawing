'use strict';
// Membership levels, the products they discount, and the price arithmetic.
// Pure calculation: no database, no clock.
const { CATEGORIES } = require('./readingTypes');

const LEVELS = ['normal', 'advanced', 'vip'];
const PAID_LEVELS = ['advanced', 'vip'];
const PERIODS = ['monthly', 'yearly'];
const PERIOD_DAYS = { monthly: 30, yearly: 365 };
const CONSULTATION = 'consultation';

/** What a discount can apply to: Deep Insights per category, and a consultation. */
const DETAIL = 'detail';
const productKeys = () => [...CATEGORIES.map((category) => `deep_insights_${category}`), DETAIL, CONSULTATION];

/** Answered by a person: a free trial does not make these cheaper. */
const TRIAL_LIST_PRICE = ['deep_insights_personal', CONSULTATION];

/** The dearest products. No discount may be so large that a month of membership and one order cost less than the order alone. */
const DEAR = ['deep_insights_forecast', 'deep_insights_personal', 'deep_insights_relationship', CONSULTATION];

function defaultMembershipSettings() {
  const discounts = (percent, onDear) => Object.fromEntries(productKeys().map((key) => [key, DEAR.includes(key) ? onDear : percent]));
  return {
    trialDays: 7,
    // A new account reads detailed reports free for this many days; after that each one is paid.
    detailFreeDays: 7,
    trialLevel: 'advanced',
    consultationCents: 8900,
    plans: {
      advanced: { monthlyCents: 900, yearlyCents: 9900 },
      vip: { monthlyCents: 1900, yearlyCents: 19900 },
    },
    discounts: {
      advanced: { ...discounts(25, 10), [DETAIL]: 40 },
      vip: { ...discounts(50, 20), [DETAIL]: 100 },
    },
  };
}

/** The percentage a level takes off a product; `trial` when the level is only being tried. */
function discountFor(settings, { level, trial }, productKey, discountKey = productKey) {
  if (level === 'normal' || (trial && TRIAL_LIST_PRICE.includes(productKey))) return 0;
  return settings.discounts[level]?.[discountKey] ?? 0;
}

/** Rounds up to the cent: a customer is never charged less than the percentage says. */
function discountedCents(baseCents, discountPercent) {
  if (!Number.isInteger(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('A discount is a whole number from 0 to 100.');
  }
  if (!Number.isFinite(baseCents) || baseCents < 0) throw new RangeError('A price cannot be negative.');
  return Math.max(0, Math.ceil((baseCents * (100 - discountPercent)) / 100));
}

function planPrice(settings, level, period) {
  if (!PAID_LEVELS.includes(level)) throw new RangeError(`No plan for level ${level}.`);
  if (!PERIODS.includes(period)) throw new RangeError(`No plan for period ${period}.`);
  return settings.plans[level][`${period}Cents`];
}

/*
 * The API camel-cases every object key it sends, which would turn a product key
 * such as `deep_insights_tarot` into another word. Over HTTP the discount table
 * is therefore a list of rows that name their product in a value.
 */
const discountRows = (settings) => productKeys().map((product) => ({
  product, advanced: settings.discounts.advanced[product] ?? 0, vip: settings.discounts.vip[product] ?? 0,
}));
function settingsToApi(settings) {
  return { ...settings, discounts: discountRows(settings) };
}
function settingsFromApi(input) {
  const discounts = { advanced: {}, vip: {} };
  for (const row of input.discounts) {
    discounts.advanced[row.product] = row.advanced;
    discounts.vip[row.product] = row.vip;
  }
  return { ...input, discounts };
}

/** A trial is told it is ending about 30% of its length before the end: 2 days of 7, never under 1. */
const trialReminderDays = (trialDays) => Math.max(1, Math.round(trialDays * 0.3));

module.exports = {
  CATEGORIES, CONSULTATION, DETAIL, LEVELS, PAID_LEVELS, PERIOD_DAYS, PERIODS,
  defaultMembershipSettings, discountFor, discountedCents, planPrice, trialReminderDays, productKeys, settingsFromApi, settingsToApi,
};

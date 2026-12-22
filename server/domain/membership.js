'use strict';
// Membership levels, the products they discount, and the price arithmetic.
// Pure calculation: no database, no clock.
// The report categories of data/categories.js, repeated here because a domain
// file takes nothing from outside domain/ (a test keeps the two lists equal).
const CATEGORIES = ['tarot', 'astrology', 'spreads', 'transit', 'synastry', 'forecast', 'personal', 'relationship'];

const LEVELS = ['normal', 'advanced', 'vip'];
const PAID_LEVELS = ['advanced', 'vip'];
const PERIODS = ['monthly', 'yearly'];
const PERIOD_DAYS = { monthly: 30, yearly: 365 };
const CONSULTATION = 'consultation';

/** What a discount can apply to: Deep Insights per category, and a consultation. */
const DETAIL = 'detail';
const productKeys = () => [...CATEGORIES.map((category) => `deep_insights_${category}`), DETAIL, CONSULTATION];

function defaultMembershipSettings() {
  const discounts = (percent) => Object.fromEntries(productKeys().map((key) => [key, percent]));
  return {
    trialDays: 7,
    // A new account reads detailed reports free for this many days; after that each one is paid.
    detailFreeDays: 30,
    trialLevel: 'advanced',
    consultationCents: 4900,
    plans: {
      advanced: { monthlyCents: 899, yearlyCents: 8900 },
      vip: { monthlyCents: 1499, yearlyCents: 14900 },
    },
    discounts: {
      advanced: discounts(40),
      vip: { ...discounts(50), [DETAIL]: 100 },
    },
  };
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

const levelRank = (level) => LEVELS.indexOf(level);

/** A trial is told it is ending about 30% of its length before the end: 2 days of 7, never under 1. */
const trialReminderDays = (trialDays) => Math.max(1, Math.round(trialDays * 0.3));

module.exports = {
  CATEGORIES, CONSULTATION, DETAIL, LEVELS, PAID_LEVELS, PERIOD_DAYS, PERIODS,
  defaultMembershipSettings, discountedCents, levelRank, planPrice, trialReminderDays, productKeys, settingsFromApi, settingsToApi,
};

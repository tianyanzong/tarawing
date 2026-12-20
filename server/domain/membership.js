'use strict';
// Membership levels, the products they discount, and the price arithmetic.
// Pure calculation: no database, no clock.
const { CATEGORIES } = require('../data/categories');

const LEVELS = ['normal', 'advanced', 'vip'];
const PAID_LEVELS = ['advanced', 'vip'];
const PERIODS = ['monthly', 'yearly'];
const PERIOD_DAYS = { monthly: 30, yearly: 365 };
const CONSULTATION = 'consultation';

/** What a discount can apply to: Deep Insights per category, and a consultation. */
const productKeys = () => [...CATEGORIES.map((category) => `deep_insights_${category}`), CONSULTATION];

function defaultMembershipSettings() {
  const discounts = (percent) => Object.fromEntries(productKeys().map((key) => [key, percent]));
  return {
    trialDays: 7,
    trialLevel: 'advanced',
    consultationCents: 4900,
    plans: {
      advanced: { monthlyCents: 899, yearlyCents: 8900 },
      vip: { monthlyCents: 1499, yearlyCents: 14900 },
    },
    discounts: { advanced: discounts(40), vip: discounts(50) },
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

const levelRank = (level) => LEVELS.indexOf(level);

module.exports = {
  CONSULTATION, LEVELS, PAID_LEVELS, PERIOD_DAYS, PERIODS,
  defaultMembershipSettings, discountedCents, levelRank, planPrice, productKeys,
};

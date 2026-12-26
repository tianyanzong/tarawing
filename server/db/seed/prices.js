'use strict';
// The prices (cents) of the two paid report tiers a site starts with; an admin
// changes them at /admin/settings. Set by the owner on 2026-12-27.

const STANDARD = { detail: 900, deepInsights: 2900 };
/** Twelve months, for one person or two: longer reports. */
const YEAR = { detail: 1900, deepInsights: 3900 };

const DEFAULT_PRICING = {
  tarot: STANDARD,
  astrology: STANDARD,
  spreads: STANDARD,
  transit: STANDARD,
  synastry: STANDARD,
  forecast: YEAR,
  // Written by a person: there is no detailed report.
  personal: { detail: 0, deepInsights: 8900 },
  relationship: YEAR,
};

const PRICE_SEED_VERSION = 1;
/** What a site started with before `PRICE_SEED_VERSION` 1. */
const EARLIER_PRICING = {
  tarot: { detail: 299, deepInsights: 499 },
  astrology: { detail: 599, deepInsights: 999 },
  spreads: { detail: 399, deepInsights: 599 },
  transit: { detail: 599, deepInsights: 999 },
  synastry: { detail: 599, deepInsights: 999 },
  forecast: { detail: 0, deepInsights: 2900 },
  personal: { detail: 0, deepInsights: 4900 },
  relationship: { detail: 0, deepInsights: 2900 },
};

/** Prices still at the earlier default become today's; one that an admin changed stays. For use once a site. */
function withCurrentPrices(pricing) {
  return Object.fromEntries(Object.entries(pricing).map(([category, prices]) => {
    const current = Object.entries(prices).map(([tier, cents]) => (
      [tier, cents === EARLIER_PRICING[category]?.[tier] ? DEFAULT_PRICING[category][tier] : cents]
    ));
    return [category, Object.fromEntries(current)];
  }));
}

module.exports = { DEFAULT_PRICING, PRICE_SEED_VERSION, withCurrentPrices };

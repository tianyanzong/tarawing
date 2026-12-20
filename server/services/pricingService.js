'use strict';
// What a customer pays: the base price, less the discount their membership
// level earns on that product. Worked out here only; a request never names a price.
const { db } = require('../db');
const { CATEGORIES, CONSULTATION, DETAIL, discountedCents, productKeys } = require('../domain/membership');
const { HttpError } = require('../utils/http');
const { getMembershipSettings } = require('./membershipSettingsService');
const { levelOf } = require('./membershipService');
const { resolvePriceCents } = require('./paymentService');

const DEEP_PREFIX = 'deep_insights_';
const DETAIL_PREFIX = 'detail_';

/** A detailed report is priced per category but discounted as one product. */
const discountKeyOf = (productKey) => (productKey.startsWith(DETAIL_PREFIX) ? DETAIL : productKey);

async function baseCentsOf(database, settings, productKey) {
  if (productKey === CONSULTATION) return settings.consultationCents;
  if (productKey.startsWith(DETAIL_PREFIX) && CATEGORIES.includes(productKey.slice(DETAIL_PREFIX.length))) {
    return resolvePriceCents(database, productKey.slice(DETAIL_PREFIX.length), 'detail');
  }
  if (!productKey.startsWith(DEEP_PREFIX) || !productKeys().includes(productKey)) {
    throw new HttpError(400, 'This product has no price.');
  }
  return resolvePriceCents(database, productKey.slice(DEEP_PREFIX.length), 'deep_insights');
}

const discountFor = (settings, level, productKey) => (
  level === 'normal' ? 0 : (settings.discounts[level]?.[discountKeyOf(productKey)] ?? 0)
);

/** `userId` may be null: a visitor pays the list price. */
async function priceFor(userId, productKey, database = db) {
  const settings = await getMembershipSettings(database);
  const level = userId ? await levelOf(userId, database) : 'normal';
  const baseCents = await baseCentsOf(database, settings, productKey);
  const discountPercent = discountFor(settings, level, productKey);
  return { baseCents, discountPercent, cents: discountedCents(baseCents, discountPercent), level };
}

/** Every product's price for one member, for the pricing page and report screens. */
async function priceTableFor(userId, database = db) {
  const settings = await getMembershipSettings(database);
  const level = await levelOf(userId, database);
  const prices = [];
  // The detailed report is priced per category, so it has no one row here.
  for (const key of productKeys().filter((product) => product !== DETAIL)) {
    const baseCents = await baseCentsOf(database, settings, key);
    const discountPercent = discountFor(settings, level, key);
    prices.push({ key, baseCents, cents: discountedCents(baseCents, discountPercent), discountPercent });
  }
  return { level, prices };
}

module.exports = { baseCentsOf, priceFor, priceTableFor };

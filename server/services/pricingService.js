'use strict';
// What a customer pays: the base price, less the discount their membership
// level earns on that product. Worked out here only; a request never names a price.
const { db } = require('../db');
const { CONSULTATION, discountedCents, productKeys } = require('../domain/membership');
const { HttpError } = require('../utils/http');
const { getMembershipSettings } = require('./membershipSettingsService');
const { levelOf } = require('./membershipService');
const { resolvePriceCents } = require('./paymentService');

const DEEP_PREFIX = 'deep_insights_';

async function baseCentsOf(database, settings, productKey) {
  if (productKey === CONSULTATION) return settings.consultationCents;
  if (!productKey.startsWith(DEEP_PREFIX) || !productKeys().includes(productKey)) {
    throw new HttpError(400, 'This product has no price.');
  }
  return resolvePriceCents(database, productKey.slice(DEEP_PREFIX.length), 'deep_insights');
}

const discountFor = (settings, level, productKey) => (
  level === 'normal' ? 0 : (settings.discounts[level]?.[productKey] ?? 0)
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
  for (const key of productKeys()) {
    const baseCents = await baseCentsOf(database, settings, key);
    const discountPercent = discountFor(settings, level, key);
    prices.push({ key, baseCents, cents: discountedCents(baseCents, discountPercent), discountPercent });
  }
  return { level, prices };
}

module.exports = { baseCentsOf, priceFor, priceTableFor };

'use strict';
// What a customer pays: the base price, less the discount their membership
// level earns on that product. Worked out here only; a request never names a price.
const { db } = require('../db');
const { CATEGORIES, CONSULTATION, DETAIL, discountedCents, productKeys } = require('../domain/membership');
const { HttpError } = require('../utils/http');
const { getMembershipSettings, offerIn } = require('./membershipSettingsService');
const { levelOf } = require('./membershipService');
const { priceCentsIn } = require('./paymentService');
const { getSiteSettings } = require('./settingsService');
const { recentSiteSettings } = require('./siteSettingsCache');

const DEEP_PREFIX = 'deep_insights_';
const DETAIL_PREFIX = 'detail_';

/** A detailed report is priced per category but discounted as one product. */
const discountKeyOf = (productKey) => (productKey.startsWith(DETAIL_PREFIX) ? DETAIL : productKey);

function baseCentsOf({ settings, site }, productKey) {
  if (productKey === CONSULTATION) return settings.consultationCents;
  if (productKey.startsWith(DETAIL_PREFIX) && CATEGORIES.includes(productKey.slice(DETAIL_PREFIX.length))) {
    return priceCentsIn(site, productKey.slice(DETAIL_PREFIX.length), 'detail');
  }
  if (!productKey.startsWith(DEEP_PREFIX) || !productKeys().includes(productKey)) {
    throw new HttpError(400, 'This product has no price.');
  }
  return priceCentsIn(site, productKey.slice(DEEP_PREFIX.length), 'deep_insights');
}

const discountFor = (settings, level, productKey) => (
  level === 'normal' ? 0 : (settings.discounts[level]?.[discountKeyOf(productKey)] ?? 0)
);

/**
 * What prices are worked out from, read once however many are asked for:
 * `{ settings, site, level }`, the membership settings, the site settings and the
 * customer's level. `userId` may be null: a visitor pays the list price.
 */
async function priceBasis(userId, database = db, readSite = () => getSiteSettings(database)) {
  const [settings, site, level] = await Promise.all([
    getMembershipSettings(database), readSite(), userId ? levelOf(userId, database) : 'normal',
  ]);
  return { settings, site, level };
}

/** The same for a page that only shows prices: its site settings may be some seconds old. */
const shownPriceBasis = (userId) => priceBasis(userId, db, recentSiteSettings);

function priceIn(basis, productKey) {
  const baseCents = baseCentsOf(basis, productKey);
  const discountPercent = discountFor(basis.settings, basis.level, productKey);
  return { baseCents, discountPercent, cents: discountedCents(baseCents, discountPercent), level: basis.level };
}

/** What an order is charged: always from the database. */
const priceFor = async (userId, productKey, database = db) => priceIn(await priceBasis(userId, database), productKey);

/** Every product's price for one member, for the pricing page and report screens. */
function priceTableIn(basis) {
  // The detailed report is priced per category, so it has no one row here.
  const prices = productKeys().filter((product) => product !== DETAIL).map((key) => {
    const { baseCents, cents, discountPercent } = priceIn(basis, key);
    return { key, baseCents, cents, discountPercent };
  });
  return { level: basis.level, prices };
}

/** List prices and the membership offer; a signed-in customer also sees what their level pays. */
async function getPriceList(userId) {
  const basis = await shownPriceBasis(userId);
  const list = { ...basis.site.pricing, membership: offerIn(basis.settings) };
  return userId ? { ...list, member: priceTableIn(basis) } : list;
}

module.exports = { baseCentsOf, getPriceList, priceBasis, priceFor, priceIn, shownPriceBasis };

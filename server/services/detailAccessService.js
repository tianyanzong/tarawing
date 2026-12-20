'use strict';
// When a detailed report is free: a new account reads them without paying for
// the first days (a setting), and a product the member's level makes free is free.
// Worked out here from the account's own record; a request never says it is new.
const { db, now } = require('../db');
const usersRepo = require('../repositories/users');
const { getMembershipSettings } = require('./membershipSettingsService');
const { priceFor } = require('./pricingService');

const DAY_MS = 24 * 60 * 60 * 1000;

/** `{ free, freeUntil, price }` for this account and category; `userId` may be null (a visitor pays the list price). */
async function detailTerms(userId, category, database = db, atIso = now()) {
  const price = await priceFor(userId, `detail_${category}`, database);
  let freeUntil = null;
  if (userId) {
    const [user, settings] = await Promise.all([usersRepo.findById(database, userId), getMembershipSettings(database)]);
    if (user) freeUntil = new Date(Date.parse(user.created_at) + settings.detailFreeDays * DAY_MS).toISOString();
  }
  const inFreePeriod = Boolean(freeUntil) && atIso < freeUntil;
  return { free: inFreePeriod || price.cents === 0, freeUntil, price };
}

module.exports = { detailTerms };

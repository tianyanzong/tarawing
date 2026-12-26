'use strict';
// When a detailed report is free: a new account reads them without paying for
// the first days (a setting), and a product the member's level makes free is free.
// Worked out here from the account's own record; a request never says it is new.
const { db, now } = require('../db');
const usersRepo = require('../repositories/users');
const { priceBasis, priceIn } = require('./pricingService');
const { needsVerifiedEmailIn } = require('./verifiedEmailService');

const DAY_MS = 24 * 60 * 60 * 1000;

/** `{ free, freeBy, needsEmail, freeUntil, price }` for this account and category; `userId` may be null (a visitor pays the list price). */
async function detailTerms(userId, category, database = db, atIso = now()) {
  const [basis, user] = await Promise.all([
    priceBasis(userId, database), userId ? usersRepo.findById(database, userId) : null,
  ]);
  return detailTermsIn(basis, user, category, atIso);
}

/** The same from what was already read: `basis` is a `priceBasis` of this user. */
function detailTermsIn(basis, user, category, atIso = now()) {
  const price = priceIn(basis, `detail_${category}`);
  const freeUntil = user
    ? new Date(Date.parse(user.created_at) + basis.settings.detailFreeDays * DAY_MS).toISOString() : null;
  const inFreePeriod = Boolean(freeUntil) && atIso < freeUntil;
  const needsEmail = inFreePeriod && price.cents !== 0 && needsVerifiedEmailIn(basis.site, user);
  const freeBy = freeReason({ price, newAccount: inFreePeriod && !needsVerifiedEmailIn(basis.site, user) });
  return { free: Boolean(freeBy), freeBy, needsEmail, freeUntil, price };
}

/** Why it is free, or null. What everybody or a new account gets is not put down to the membership. */
function freeReason({ price, newAccount }) {
  if (price.baseCents === 0) return 'price';
  if (newAccount) return 'new_account';
  return price.cents === 0 ? 'member' : null;
}

module.exports = { detailTerms, detailTermsIn };

'use strict';
// Whether a discount code fits an order, what the order then costs, and how long an unpaid
// order keeps its code. The price without a code (`regular`) is what the customer's level
// pays; a code works from the list price instead, and the lower of the two counts.
//
// Everything that changes the code of an order locks in one order: the customer, their
// orders, then the code. The lock on the code is what makes the last use go to one person.
const { db, now } = require('../db');
const { planPrice } = require('../domain/membership');
const { HOLD_MS, productKindOf, promoPrice, promoRefusal } = require('../domain/promo');
const ordersRepo = require('../repositories/orders');
const promosRepo = require('../repositories/promos');
const usersRepo = require('../repositories/users');
const { HttpError } = require('../utils/http');
const { getMembershipSettings } = require('./membershipSettingsService');
const { parseProductCode } = require('./paymentService');
const { priceFor } = require('./pricingService');
const { needsVerifiedEmail } = require('./verifiedEmailService');

const later = (iso, ms) => new Date(Date.parse(iso) + ms).toISOString();

/** The columns of an order at the customer's own price. */
const plainValues = ({ baseCents, cents, discountPercent }) => ({ amountCents: cents, listPriceCents: baseCents, discountPercent });

/** `{ baseCents, cents, discountPercent }` of what an order is for, without a code. */
async function regularPrice(userId, productCode) {
  const parsed = parseProductCode(productCode);
  if (parsed?.kind !== 'membership') return priceFor(userId, productCode);
  const cents = planPrice(await getMembershipSettings(db), parsed.level, parsed.period);
  return { baseCents: cents, cents, discountPercent: 0 };
}

/** Meant for one person or one use each: such a code moves from one unpaid order of theirs to another. */
const moves = (promo) => promo.kind !== 'site' || promo.once_per_user;

const holds = (order, at) => Boolean(order.promo_id) && order.promo_held_until > at;

const valuesWith = (promo, regular, at) => ({
  amountCents: promoPrice(promo, regular.baseCents), listPriceCents: regular.baseCents, discountPercent: 0,
  promoId: promo.id, promoCode: promo.code, promoHeldUntil: later(at, HOLD_MS),
});

/**
 * For each code either `{ promo, refusal }` or `{ promo, values }`, the columns of the order with it.
 * Two questions to the database, however many codes there are. With `moving`, a code on another
 * unpaid order of the customer counts as free: right for a first look, never under the locks.
 */
async function weigh(database, promos, order, regular, at, { moving = false } = {}) {
  const bought = promos.some((promo) => promo?.source === 'welcome')
    && (await promosRepo.hasBought(database, order.user_id, order.id)).bought;
  const counts = new Map((await promosRepo.countUses(
    database, promos.filter(Boolean).map((promo) => promo.id), { userId: order.user_id, orderId: order.id, at },
  )).map((row) => [row.promo_id, row]));
  return promos.map((promo) => {
    const { live = 0, mine = 0, movable = 0 } = counts.get(promo?.id) || {};
    const free = moving && promo && moves(promo) ? movable : 0;
    const refusal = promoRefusal(promo, {
      userId: order.user_id, kind: productKindOf(order.product_code), listCents: regular.baseCents, regularCents: regular.cents,
      liveUses: live - free, userUses: mine - free, firstOrder: !bought, at,
    });
    return refusal ? { promo, refusal } : { promo, values: valuesWith(promo, regular, at) };
  });
}

/**
 * The columns an unpaid order gets when it is opened again. A code it still keeps stays,
 * even if the promotion has ended meanwhile; one it no longer keeps must be free to use again.
 */
async function pricedAgain(tx, order, regular, at) {
  if (!order.promo_id) return plainValues(regular);
  const promo = await promosRepo.lock(tx, order.promo_id);
  if (promo && holds(order, at)) {
    const values = valuesWith(promo, regular, at);
    return values.amountCents < regular.cents ? { ...values, promoHeldUntil: order.promo_held_until } : plainValues(regular);
  }
  const [{ values }] = await weigh(tx, [promo], order, regular, at);
  return values || plainValues(regular);
}

/**
 * Before an order is paid on this site: makes sure that it still has its code, and keeps it for `ms`.
 * If the code is gone the order goes back to its own price and the customer is told.
 */
async function keepCode(order, ms = HOLD_MS) {
  if (!order.promo_id) return;
  const regular = await regularPrice(order.user_id, order.product_code);
  const lost = await db.tx(async (tx) => {
    await usersRepo.lock(tx, order.user_id);
    const current = await ordersRepo.lockById(tx, order.id);
    if (!current?.promo_id || !['pending', 'failed'].includes(current.status)) return false;
    const at = now();
    if (!holds(current, at)) {
      const values = await pricedAgain(tx, current, regular, at);
      if (values.amountCents !== current.amount_cents || !values.promoId) {
        await ordersRepo.reprice(tx, current.id, values, at);
        return true;
      }
    }
    await ordersRepo.holdPromo(tx, current.id, later(at, ms));
    return false;
  });
  if (lost) {
    throw new HttpError(409, 'The discount code of this order can no longer be used, so its price has changed. Look at the new price first.', { code: 'PRICE_CHANGED' });
  }
}

/** A coupon for new customers waits for a confirmed email address, like the other free offers. */
async function emailMissingFor(promo, userId) {
  return promo?.source === 'welcome' && needsVerifiedEmail(await usersRepo.findById(db, userId), db);
}

module.exports = { emailMissingFor, holds, keepCode, later, moves, plainValues, pricedAgain, regularPrice, weigh };

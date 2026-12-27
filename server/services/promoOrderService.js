'use strict';
// What a customer does with a discount code on an order they have not paid yet: see which
// fit, use one, take it off, and finish an order that the code makes free.
const { db, now } = require('../db');
const { codeRefusal, normaliseCode } = require('../domain/promo');
const ordersRepo = require('../repositories/orders');
const promosRepo = require('../repositories/promos');
const usersRepo = require('../repositories/users');
const { HttpError } = require('../utils/http');
const { customerOrder } = require('./orderView');
const { parseProductCode } = require('./paymentService');
const { settleOrder } = require('./paymentVerificationService');
const {
  emailMissingFor, keepCode, moves, plainValues, regularPrice, weigh,
} = require('./promoHoldService');
const { orderReference } = require('./reportFlowService');
const { refuseSecondMembership } = require('./secondMembershipService');
const { closePaymentPages, refuseOpenPages } = require('./stripeCheckoutService');
const { emailNotVerified } = require('./verifiedEmailService');

const UNPAID = ['pending', 'failed'];
const refuse = ({ reason, message }) => new HttpError(reason === 'unknown' ? 404 : 400, message, { code: `PROMO_${reason.toUpperCase()}` });

async function unpaidOrder(orderId, userId, database = db, find = ordersRepo.findForUser) {
  const order = await find(database, orderId, userId);
  if (!order) throw new HttpError(404, 'Order not found.');
  if (!UNPAID.includes(order.status)) throw new HttpError(409, 'The price of this order can no longer change.');
  return order;
}

const shownOrder = (order) => customerOrder(order, { reference: orderReference(order.id) });
const again = async (orderId) => shownOrder(await ordersRepo.findById(db, orderId));

/** The order as it is now, and the codes that would make it cheaper, the cheapest first. */
async function getOffers(orderId, userId) {
  const order = await unpaidOrder(orderId, userId);
  const at = now();
  const [regular, promos] = await Promise.all([
    regularPrice(userId, order.product_code), promosRepo.listForCheckout(db, userId, at),
  ]);
  const weighed = promos.length ? await weigh(db, promos, order, regular, at, { moving: true }) : [];
  const offers = weighed.filter(({ values }) => values).map(({ promo, values }) => ({
    code: promo.code, name: promo.name, own: Boolean(promo.user_id), percent_off: promo.percent_off, amount_off_cents: promo.amount_off_cents,
    ends_at: promo.ends_at, price_cents: values.amountCents,
  })).sort((a, b) => a.price_cents - b.price_cents);
  return { order: shownOrder(order), offers };
}

async function applyCode(orderId, userId, { code }) {
  const order = await unpaidOrder(orderId, userId);
  const promo = await promosRepo.findByCode(db, normaliseCode(code));
  const refusal = codeRefusal(promo, { userId, at: now() });
  if (refusal) throw refuse(refusal);
  if (await emailMissingFor(promo, userId)) throw emailNotVerified('Confirm your email address to use this coupon.');

  const regular = await regularPrice(userId, order.product_code);
  // Asked before any payment page is closed for it; the answer that counts comes under the locks.
  const [early] = await weigh(db, [promo], order, regular, now(), { moving: true });
  if (early.refusal) throw refuse(early.refusal);
  const others = moves(promo) ? await promosRepo.listHeldElsewhere(db, promo.id, { userId, orderId, at: now() }) : [];
  // A page opened at another price could still be paid. Stripe is asked outside the transaction.
  await closePaymentPages([order, ...others]);
  const otherPrices = await Promise.all(others.map((other) => regularPrice(userId, other.product_code)));

  await db.tx(async (tx) => {
    await usersRepo.lock(tx, userId);
    const current = await unpaidOrder(orderId, userId, tx, ordersRepo.lockForUser);
    refuseOpenPages([current]);
    const at = now();
    for (const [index, other] of others.entries()) {
      const held = await ordersRepo.lockById(tx, other.id);
      if (held?.promo_id === promo.id && UNPAID.includes(held.status)) {
        refuseOpenPages([held]);
        await ordersRepo.reprice(tx, held.id, plainValues(otherPrices[index]), at);
      }
    }
    const locked = await promosRepo.lock(tx, promo.id);
    const [{ refusal: refused, values }] = await weigh(tx, [locked], current, regular, at);
    if (refused) throw refuse(refused);
    await promosRepo.claim(tx, promo.id, userId, at);
    await ordersRepo.reprice(tx, orderId, values, at);
  });
  return again(orderId);
}

async function removeCode(orderId, userId) {
  const order = await unpaidOrder(orderId, userId);
  if (!order.promo_id) return shownOrder(order);
  const regular = await regularPrice(userId, order.product_code);
  await closePaymentPages([order]);
  await db.tx(async (tx) => {
    await usersRepo.lock(tx, userId);
    const current = await unpaidOrder(orderId, userId, tx, ordersRepo.lockForUser);
    refuseOpenPages([current]);
    await ordersRepo.reprice(tx, orderId, plainValues(regular), now());
  });
  return again(orderId);
}

/** An order that costs nothing with its code is finished by the customer; there is nothing to verify. */
async function confirmFree(orderId, userId) {
  const order = await unpaidOrder(orderId, userId);
  if (order.amount_cents !== 0) throw new HttpError(400, 'This order still has to be paid.');
  const parsed = parseProductCode(order.product_code);
  if (!parsed) throw new HttpError(400, 'Unsupported order product.');
  if (parsed.kind === 'membership') await refuseSecondMembership(userId, order.product_code);
  await keepCode(order);
  // Paid only if it still costs nothing: the code may be taken off at this very moment.
  const settled = await settleOrder(order, parsed, {
    gateway: true, channel: order.promo_id ? 'promo:free' : 'member:free', amountCents: 0, action: 'payment.free',
  });
  return shownOrder(settled.order);
}

module.exports = { applyCode, confirmFree, getOffers, removeCode };

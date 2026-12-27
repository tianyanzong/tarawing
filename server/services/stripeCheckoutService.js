'use strict';
// Starting a card payment: a Stripe Checkout page for an order the customer
// already has. The amount comes from the order, which the server priced; the
// client says only which order. Stripe's page takes the card, never this site.
const { db, now } = require('../db');
const { MIN_CHARGE_CENTS } = require('../domain/stripe');
const ordersRepo = require('../repositories/orders');
const usersRepo = require('../repositories/users');
const { HttpError } = require('../utils/http');
const { logger } = require('../utils/logger');
const { parseProductCode, TIER_LABEL } = require('./paymentService');
const { CARD_HOLD_MS } = require('../domain/promo');
const { keepCode } = require('./promoHoldService');
const { getSiteSettings } = require('./settingsService');
const stripe = require('./stripeClient');
const { RENEWS_ALREADY, currentCustomer, renewingSubscriptions } = require('./stripeSubscriptionService');
const { cardPaymentsAvailable, getStripeConfig } = require('./stripeSettingsService');

const LEVEL_NAME = { advanced: 'Advanced', vip: 'VIP' };
const CARD_PAID = 'CARD_PAID';
const INTERVAL = { monthly: 'month', yearly: 'year' };

async function siteUrl() {
  const settings = await getSiteSettings();
  return settings.smtp?.publicSiteUrl || process.env.PUBLIC_SITE_URL || 'http://localhost:3300';
}

function describe(order, parsed) {
  if (parsed.kind === 'membership') return `Tarawing ${LEVEL_NAME[parsed.level]} membership (${parsed.period})`;
  if (parsed.kind === 'consultation') return 'Tarawing consultation';
  return `Tarawing ${TIER_LABEL[parsed.tier] || 'report'}`;
}

function pathFor(order, parsed) {
  if (parsed.kind === 'membership') return '/membership';
  if (order.reading_id) return `/readings/${order.reading_id}`;
  return '/dashboard';
}

/** The order's payment page as Stripe has it now; one that was just paid is refused. */
async function readPage(order) {
  let session;
  try {
    session = await stripe.getCheckoutSession(order.stripe_session_id);
  } catch (err) {
    if (!stripe.isMissing(err)) throw err;
    session = {};
  }
  if (session.status === 'complete') {
    throw new HttpError(409, 'A card payment for this order is being confirmed. Look again in a minute.', { code: CARD_PAID });
  }
  return session;
}

/** Lets go of the page before it closes: Stripe reports a closed page, and that cancels its order. */
async function closePage(order, session) {
  const sessionId = order.stripe_session_id;
  const { rowCount } = await ordersRepo.clearStripeSession(db, order.id, sessionId, now());
  if (!rowCount) throw new HttpError(409, 'The payment page is already being opened. Try again.');
  if (session.status === 'open') {
    try {
      await stripe.expireCheckoutSession(sessionId);
    } catch (err) {
      await ordersRepo.setStripeSession(db, order.id, { sessionId, livemode: Boolean(session.livemode), at: now() });
      throw err;
    }
  }
}

/**
 * The order's earlier payment page, if it can still be used. A page that cannot
 * is closed first: an order with two open pages can be paid twice.
 */
async function openPageFor(order) {
  if (!order.stripe_session_id) return null;
  const session = await readPage(order);
  if (session.status === 'open' && session.amount_total === order.amount_cents) return session;
  await closePage(order, session);
  return null;
}

/**
 * Before orders are deleted: closes their payment pages, so nobody pays for what is
 * gone. Throws, and nothing may be deleted, when a page was just paid or cannot be
 * closed. Asks Stripe, so never call it inside a transaction.
 */
async function closePaymentPages(orders) {
  const open = orders.filter((order) => order.stripe_session_id);
  if (!open.length) return;
  const { mode, secretKey } = await getStripeConfig();
  for (const order of open) {
    if (order.livemode && mode !== 'live') {
      logger.error('A live payment page cannot be closed while Stripe is in test mode', { orderId: order.id });
      throw new HttpError(409, 'An open card payment page could not be closed just now. Try again later.');
    }
    // A test page these keys cannot reach takes no real money: it is only let go of.
    const outOfReach = !order.livemode && (mode === 'live' || !secretKey);
    await closePage(order, outOfReach ? {} : await readPage(order));
  }
}

/**
 * Before the customer says they paid another way: closes the order's card page, so it is
 * not paid twice. Refused when the card was just paid. A page that cannot be closed does
 * not stop them, since their money may already be on its way; its id is returned, and
 * paying it later raises an alert. Asks Stripe, so never call it inside a transaction.
 */
async function leaveCardPage(order) {
  try {
    await closePaymentPages([order]);
    return null;
  } catch (err) {
    if (err.details?.code === CARD_PAID) throw err;
    logger.warn('A card page stays open beside a submitted payment', { err, orderId: order.id });
    return order.stripe_session_id;
  }
}

/** Inside the deleting transaction, on the locked orders: a page opened since `closePaymentPages` stops it. */
function refuseOpenPages(orders) {
  if (orders.some((order) => order.stripe_session_id)) {
    throw new HttpError(409, 'A payment page was opened meanwhile. Try again.');
  }
}

/** The customer's unpaid orders for other membership plans that have a payment page. */
const otherPlansWithPage = async (order) => (await ordersRepo.listUnpaidOfUser(db, order.user_id))
  .filter((other) => other.id !== order.id && other.stripe_session_id && parseProductCode(other.product_code)?.kind === 'membership');

/** Each plan paid by card is a subscription of its own, so only one plan has a page at a time. */
async function closeOtherPlans(order) {
  try {
    await closePaymentPages(await otherPlansWithPage(order));
  } catch (err) {
    if (err.details?.code !== CARD_PAID) throw err;
    throw new HttpError(409, 'A card payment for another membership is being confirmed. Look again in a minute.', { code: CARD_PAID });
  }
}

/**
 * After a membership was submitted as paid another way: closes the card pages of the other
 * plans. The submission stands whatever happens here; a page that stays open and is paid
 * raises an alert. Called once the submission is saved, so a page opening meanwhile sees it.
 */
async function leaveOtherPlans(order) {
  try {
    for (const other of await otherPlansWithPage(order)) await leaveCardPage(other);
  } catch (err) {
    logger.warn('A card page of another membership was just paid or could not be looked at', { err, orderId: order.id });
  }
}

/** A plan paid by card beside a submitted payment for another would make two memberships. */
async function refuseBesideSubmitted(order) {
  if ((await ordersRepo.listSubmittedMemberships(db, order.user_id)).length) {
    throw new HttpError(409, 'A membership payment you submitted is being checked. You can pay by card once that is done.');
  }
}

/**
 * A discount code lowers only the first payment of a subscription: Stripe is told the list
 * price, which it renews at, and takes the difference off once.
 */
async function firstPaymentDiscount(order) {
  const offCents = order.list_price_cents - order.amount_cents;
  if (!order.promo_id || offCents <= 0) return null;
  const coupon = await stripe.createCoupon({
    amount_off: offCents, currency: 'usd', duration: 'once', max_redemptions: 1, name: `Code ${order.promo_code}`,
    metadata: { order_id: order.id },
  }, `coupon:${order.id}:${order.list_price_cents}:${order.amount_cents}`);
  return { unitCents: order.list_price_cents, discounts: [{ coupon: coupon.id }] };
}

/** `{ url }` of the Stripe page where this order is paid. */
async function startCheckout(orderId, userId) {
  if (!(await cardPaymentsAvailable(userId))) throw new HttpError(400, 'Card payments are not available.');
  const found = await ordersRepo.findForUser(db, orderId, userId);
  if (!found) throw new HttpError(404, 'Order not found.');
  // The page can be paid for a day, so the order keeps its discount code that long.
  await keepCode(found, CARD_HOLD_MS);
  const order = await ordersRepo.findById(db, orderId);
  if (!['pending', 'failed'].includes(order.status)) {
    throw new HttpError(400, order.status === 'paid' ? 'This order is already paid.' : 'This order cannot be paid by card now.');
  }
  const parsed = parseProductCode(order.product_code);
  if (!parsed) throw new HttpError(400, 'Unsupported order product.');
  if (order.amount_cents < MIN_CHARGE_CENTS) {
    throw new HttpError(400, 'This amount is below what a card payment can take. Pay another way.');
  }
  const user = await usersRepo.findById(db, userId);
  const customerId = await currentCustomer(userId);
  if (parsed.kind === 'membership' && (await renewingSubscriptions(customerId)).length) {
    throw new HttpError(409, RENEWS_ALREADY);
  }
  const subscription = parsed.kind === 'membership';
  if (subscription) {
    await refuseBesideSubmitted(order);
    await closeOtherPlans(order);
  }
  const open = await openPageFor(order);
  if (open) return { url: open.url };

  const base = await siteUrl();
  const path = pathFor(order, parsed);

  const reduced = subscription ? await firstPaymentDiscount(order) : null;
  const params = {
    mode: subscription ? 'subscription' : 'payment',
    client_reference_id: order.id,
    metadata: { order_id: order.id },
    line_items: [{
      quantity: 1,
      price_data: {
        currency: 'usd',
        unit_amount: reduced ? reduced.unitCents : order.amount_cents,
        product_data: { name: describe(order, parsed) },
        ...(subscription ? { recurring: { interval: INTERVAL[parsed.period] } } : {}),
      },
    }],
    success_url: new URL(`${path}?paid=1`, base).toString(),
    cancel_url: new URL(path, base).toString(),
  };
  if (reduced) params.discounts = reduced.discounts;
  if (subscription) params.subscription_data = { metadata: { order_id: order.id } };
  else params.payment_intent_data = { metadata: { order_id: order.id } };
  if (customerId) params.customer = customerId;
  else params.customer_email = user.email;

  // Asked twice within the minute, the same unchanged order gives the same session. Closing
  // a page changes the order, so a new request never gets the closed page back.
  const session = await stripe.createCheckoutSession(
    params, `checkout:${order.id}:${order.amount_cents}:${order.updated_at}:${Math.floor(Date.now() / 60000)}`,
  );
  const { rowCount } = await ordersRepo.setStripeSession(db, order.id, {
    sessionId: session.id, livemode: Boolean(session.livemode), at: now(),
  });
  if (!rowCount) {
    // Another request opened a page for this order, or the order was settled meanwhile.
    const current = await ordersRepo.findById(db, order.id);
    if (current?.stripe_session_id !== session.id) {
      await stripe.expireCheckoutSession(session.id)
        .catch((err) => logger.warn('Could not close an unused payment page', { err, orderId: order.id }));
      throw new HttpError(409, 'This order changed while the payment page was opening. Try again.');
    }
  }
  // What happened to another plan at the same moment was not seen above.
  if (subscription) {
    const submitted = (await ordersRepo.listSubmittedMemberships(db, userId)).length;
    if (submitted || (await otherPlansWithPage(order)).length) {
      await closePaymentPages([await ordersRepo.findById(db, order.id)]);
      if (submitted) await refuseBesideSubmitted(order);
      throw new HttpError(409, 'A payment page for another membership was opened meanwhile. Try again.');
    }
  }
  return { url: session.url };
}

/** A membership's own Stripe page: change the card, or cancel (the period already paid for stays). */
async function openPortal(userId) {
  if (!(await cardPaymentsAvailable(userId))) throw new HttpError(400, 'Card payments are not available.');
  const customerId = await currentCustomer(userId);
  if (!customerId) throw new HttpError(400, 'You have no card subscription to manage.');
  const session = await stripe.createPortalSession({
    customer: customerId,
    return_url: new URL('/membership', await siteUrl()).toString(),
  });
  return { url: session.url };
}

module.exports = { closePaymentPages, leaveCardPage, leaveOtherPlans, openPortal, refuseOpenPages, startCheckout };

'use strict';
// Starting a card payment: a Stripe Checkout page for an order the customer
// already has. The amount comes from the order, which the server priced; the
// client says only which order. Stripe's page takes the card, never this site.
const { db, now } = require('../db');
const { MIN_CHARGE_CENTS } = require('../domain/stripe');
const ordersRepo = require('../repositories/orders');
const stripeCustomersRepo = require('../repositories/stripeCustomers');
const usersRepo = require('../repositories/users');
const { HttpError } = require('../utils/http');
const { logger } = require('../utils/logger');
const { parseProductCode, TIER_LABEL } = require('./paymentService');
const { getSiteSettings } = require('./settingsService');
const stripe = require('./stripeClient');
const { renewingSubscriptions } = require('./stripeSubscriptionService');
const { cardPaymentsAvailable, getStripeConfig } = require('./stripeSettingsService');

const LEVEL_NAME = { advanced: 'Advanced', vip: 'VIP' };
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

/**
 * The order's earlier payment page, if it can still be used. A page that cannot
 * is closed first: an order with two open pages can be paid twice.
 */
async function openPageFor(order) {
  const sessionId = order.stripe_session_id;
  if (!sessionId) return null;
  let session;
  try {
    session = await stripe.getCheckoutSession(sessionId);
  } catch (err) {
    if (!stripe.isMissing(err)) throw err;
    session = {};
  }
  if (session.status === 'complete') {
    throw new HttpError(409, 'A card payment for this order is being confirmed. Look again in a minute.');
  }
  if (session.status === 'open' && session.amount_total === order.amount_cents) return session;

  // Let go of it before it closes: Stripe reports a closed page, and that cancels its order.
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
  return null;
}

/** The account's customer in the mode the keys belong to. */
const currentCustomer = async (userId) => stripeCustomersRepo.find(db, userId, (await getStripeConfig()).mode === 'live');

/** `{ url }` of the Stripe page where this order is paid. */
async function startCheckout(orderId, userId) {
  if (!(await cardPaymentsAvailable())) throw new HttpError(400, 'Card payments are not available.');
  const order = await ordersRepo.findForUser(db, orderId, userId);
  if (!order) throw new HttpError(404, 'Order not found.');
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
    throw new HttpError(409, 'You already have a card subscription that renews. Cancel it under "Manage card subscription" first; the period you paid for stays.');
  }
  const open = await openPageFor(order);
  if (open) return { url: open.url };

  const base = await siteUrl();
  const path = pathFor(order, parsed);
  const subscription = parsed.kind === 'membership';

  const params = {
    mode: subscription ? 'subscription' : 'payment',
    client_reference_id: order.id,
    metadata: { order_id: order.id },
    line_items: [{
      quantity: 1,
      price_data: {
        currency: 'usd',
        unit_amount: order.amount_cents,
        product_data: { name: describe(order, parsed) },
        ...(subscription ? { recurring: { interval: INTERVAL[parsed.period] } } : {}),
      },
    }],
    success_url: new URL(`${path}?paid=1`, base).toString(),
    cancel_url: new URL(path, base).toString(),
  };
  if (subscription) params.subscription_data = { metadata: { order_id: order.id } };
  else params.payment_intent_data = { metadata: { order_id: order.id } };
  if (customerId) params.customer = customerId;
  else params.customer_email = user.email;

  // The same order and amount within the minute is the same session, if the page is submitted twice.
  const session = await stripe.createCheckoutSession(
    params, `checkout:${order.id}:${order.amount_cents}:${Math.floor(Date.now() / 60000)}`,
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
  return { url: session.url };
}

/** A membership's own Stripe page: change the card, or cancel (the period already paid for stays). */
async function openPortal(userId) {
  if (!(await cardPaymentsAvailable())) throw new HttpError(400, 'Card payments are not available.');
  const customerId = await currentCustomer(userId);
  if (!customerId) throw new HttpError(400, 'You have no card subscription to manage.');
  const session = await stripe.createPortalSession({
    customer: customerId,
    return_url: new URL('/membership', await siteUrl()).toString(),
  });
  return { url: session.url };
}

module.exports = { openPortal, startCheckout };

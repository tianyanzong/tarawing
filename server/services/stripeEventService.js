'use strict';
// What a verified Stripe event does. Stripe sends an event more than once and
// not always in order, so each handler can run again without harm: an order is
// changed only from the status it expects, and an event id is remembered.
const { db, id, now } = require('../db');
const ordersRepo = require('../repositories/orders');
const stripeEventsRepo = require('../repositories/stripeEvents');
const stripeCustomersRepo = require('../repositories/stripeCustomers');
const { HttpError } = require('../utils/http');
const { logger } = require('../utils/logger');
const { recordAuditEvent } = require('./auditService');
const { grantPurchase } = require('./membershipService');
const { emailAdmin, emailCustomer, inBackground } = require('./paymentNoticeService');
const { applyRefund, settleOrder } = require('./paymentVerificationService');
const { parseProductCode } = require('./paymentService');
const { isSubmittedOrderStatus, orderReference } = require('./reportFlowService');
const { raisePaymentAlert } = require('./paymentAlertService');
const { renewingSubscriptions, stopSubscription } = require('./stripeSubscriptionService');
const { NOTICE_LINK, sendNotice } = require('./notificationService');

const idOf = (value) => (typeof value === 'string' ? value : value?.id || null);
const subscriptionOf = (invoice) => idOf(invoice.subscription) || idOf(invoice.parent?.subscription_details?.subscription);
const metadataOrderOf = (invoice) => (
  invoice.subscription_details?.metadata?.order_id || invoice.parent?.subscription_details?.metadata?.order_id || null
);

/** In the app with the text of this kind, and by email. */
async function tell(userId, kind, subject, line) {
  await sendNotice(db, kind, { userId, link: NOTICE_LINK.membership });
  inBackground(emailCustomer(db, userId, { subject, lines: [line], path: '/membership' }));
}

/**
 * Money the order cannot take: it is already paid, or was cancelled or refunded.
 * A subscription is stopped so that it does not charge again; giving the money
 * back is left to a person, who finds Stripe's ids in the alert.
 */
async function reportExtraPayment(order, { subscriptionId, paymentIntent }) {
  let stopped = '';
  if (subscriptionId) {
    try {
      await stopSubscription(subscriptionId);
      stopped = ' Its subscription was stopped.';
    } catch (err) {
      logger.error('Could not stop an extra subscription', { err, orderId: order.id });
      stopped = ' Its subscription could NOT be stopped: cancel it in Stripe, or it charges again.';
    }
  }
  const duplicate = order.status === 'paid';
  await raisePaymentAlert(order, duplicate ? 'duplicate' : 'unexpected', {
    subject: duplicate ? 'An order was paid twice' : 'A card payment needs a look',
    message: `${duplicate ? 'A second payment arrived for an order that is already paid.' : `A card payment arrived for an order that is "${order.status}".`}`
      + `${stopped} Refund ${paymentIntent || subscriptionId || 'it'} in Stripe if it was not meant.`,
    metadata: { subscriptionId, paymentIntent },
  });
}

/**
 * Money for an order that no longer exists. An order is always stored before its
 * payment page, so asking Stripe to send the event again would not bring it back.
 * Its subscription is left to a person: nothing here proves that it is ours.
 */
const reportOrphanPayment = (orderId, { subscriptionId, paymentIntent }) => raisePaymentAlert({ id: orderId }, 'orphan', {
  subject: 'A card payment has no order',
  message: 'A card payment arrived for an order that no longer exists. '
    + `Refund ${paymentIntent || subscriptionId || 'it'} in Stripe${subscriptionId ? ` and cancel subscription ${subscriptionId}, or it charges again` : ''}.`,
  metadata: { subscriptionId, paymentIntent },
});

/** Two payment pages opened side by side can both be paid; the customer then has two subscriptions. */
async function reportSecondSubscription(order, customerId, subscriptionId) {
  try {
    const others = (await renewingSubscriptions(customerId)).filter((sub) => sub.id !== subscriptionId);
    if (!others.length) return;
    await raisePaymentAlert(order, 'two_subscriptions', {
      subject: 'A customer has two card subscriptions',
      message: 'This customer now has more than one membership subscription that renews. Ask which one they want and cancel the other in Stripe.',
      metadata: { subscriptionId, others: others.map((sub) => sub.id) },
    });
  } catch (err) {
    // The payment is settled; this check must not make Stripe send it again.
    logger.warn('Could not check for other subscriptions', { err, orderId: order.id });
  }
}

/** The card paid one plan while a payment submitted for another still waits to be checked. */
async function reportSubmittedMembership(order) {
  const [submitted] = await ordersRepo.listSubmittedMemberships(db, order.user_id);
  if (!submitted) return;
  await raisePaymentAlert(order, 'two_memberships', {
    subject: 'A customer may have paid for two memberships',
    message: `The card was charged for this plan while the payment for ${orderReference(submitted.id)} waits to be checked. `
      + 'Ask which one they want before you verify it.',
    metadata: { submittedOrderId: submitted.id },
  });
}

async function onSessionPaid(session) {
  const order = await ordersRepo.findByStripeSession(db, session.id)
    || (session.client_reference_id ? await ordersRepo.findById(db, session.client_reference_id) : null);
  // Without a number to look for: say so, and Stripe sends the event again.
  if (!order && !session.client_reference_id) throw new HttpError(404, 'No order for this payment yet.');
  if (!['paid', 'no_payment_required'].includes(session.payment_status)) return;
  const ids = { subscriptionId: idOf(session.subscription), paymentIntent: idOf(session.payment_intent) };
  if (!order) {
    await reportOrphanPayment(session.client_reference_id, ids);
    return;
  }

  const parsed = parseProductCode(order.product_code);
  if (!parsed) throw new HttpError(400, 'Unsupported order product.');
  const { rowCount } = await ordersRepo.claimStripePayment(db, order.id, ids);
  if (!rowCount) {
    const current = await ordersRepo.findById(db, order.id);
    if (current) await reportExtraPayment(current, ids);
    else await reportOrphanPayment(order.id, ids);
    return;
  }
  const livemode = Boolean(session.livemode);
  let customerId = await stripeCustomersRepo.find(db, order.user_id, livemode);
  if (session.customer && !customerId) {
    customerId = idOf(session.customer);
    await stripeCustomersRepo.add(db, { userId: order.user_id, livemode, customerId, at: now() })
      .catch((err) => logger.warn('Could not save the Stripe customer', { err }));
  }

  let settled;
  try {
    settled = await settleOrder(order, parsed, { gateway: true, channel: 'stripe' });
  } catch (err) {
    if (!(err instanceof HttpError) || err.status >= 500) throw err;
    const current = await ordersRepo.findById(db, order.id);
    // This same payment, reported again after it was refunded, is nothing new.
    if (current.status !== 'refunded') await reportExtraPayment(current, ids);
    return;
  }
  if (settled.alreadyVerified) {
    // An admin confirmed a QR payment while the card payment was on its way.
    if (settled.order.channel !== 'stripe') await reportExtraPayment(settled.order, ids);
    return;
  }
  if (isSubmittedOrderStatus(order.status)) {
    // The order leaves the list of payments to verify, so nobody would look for the other one.
    await raisePaymentAlert(order, 'both_ways', {
      subject: 'An order may have been paid twice',
      message: `The customer submitted a payment by ${order.payment_method_name || 'QR code'}, and then the card was charged. `
        + 'Look for the first payment; if it arrived, return one of the two.',
      metadata: ids,
    });
  }
  if (Number.isInteger(session.amount_total) && session.amount_total !== order.amount_cents) {
    await raisePaymentAlert(order, 'amount', {
      subject: 'A card payment differs from its order',
      message: `Stripe took ${session.amount_total} cents; the order says ${order.amount_cents}.`,
      metadata: { ...ids, takenCents: session.amount_total, orderCents: order.amount_cents },
    });
  }
  if (parsed.kind === 'membership') await reportSubmittedMembership(order);
  if (ids.subscriptionId) await reportSecondSubscription(order, customerId, ids.subscriptionId);
}

async function onInvoicePaid(invoice) {
  const subscriptionId = subscriptionOf(invoice);
  if (!subscriptionId) return;
  const first = (await ordersRepo.findByStripeSubscription(db, subscriptionId))
    || (metadataOrderOf(invoice) ? await ordersRepo.findById(db, metadataOrderOf(invoice)) : null);
  const intent = idOf(invoice.payment_intent);
  if (!first) {
    if (!metadataOrderOf(invoice)) throw new HttpError(404, 'No order for this subscription yet.');
    // The checkout event raises the alert for the first payment.
    if (invoice.billing_reason === 'subscription_cycle' && invoice.amount_paid > 0) {
      await reportOrphanPayment(metadataOrderOf(invoice), { subscriptionId, paymentIntent: intent });
    }
    return;
  }

  if (invoice.billing_reason !== 'subscription_cycle') {
    // The first invoice: the checkout event pays the order; this keeps what refunds need.
    // One that belongs to a second payment changes nothing: its checkout event raises the alert.
    await ordersRepo.claimStripePayment(db, first.id, { subscriptionId, paymentIntent: intent });
    return;
  }
  if (!(invoice.amount_paid > 0) || (await ordersRepo.findByStripeInvoice(db, invoice.id))) return;

  if (first.stripe_subscription_id !== subscriptionId) {
    await reportExtraPayment(first, { subscriptionId, paymentIntent: intent });
    return;
  }

  const parsed = parseProductCode(first.product_code);
  if (parsed?.kind !== 'membership') return;
  const renewalId = id('ord');
  const granted = await db.tx(async (tx) => {
    await ordersRepo.insertRenewal(tx, {
      id: renewalId, userId: first.user_id, productCode: first.product_code, amountCents: invoice.amount_paid,
      subscriptionId, invoiceId: invoice.id, paymentIntent: intent, livemode: Boolean(invoice.livemode), at: now(),
    });
    return grantPurchase(tx, await ordersRepo.findById(tx, renewalId));
  });
  inBackground(emailCustomer(db, first.user_id, {
    subject: 'Your Tarawing membership was renewed', lines: [granted.message], path: '/membership',
  }));
}

async function onPaymentFailed(invoice) {
  const subscriptionId = subscriptionOf(invoice);
  const first = subscriptionId ? await ordersRepo.findByStripeSubscription(db, subscriptionId) : null;
  if (!first) return;
  await tell(first.user_id, 'renewal_failed', 'Your Tarawing renewal could not be charged',
    'We could not charge your card for the next membership period. Update your card from the Membership page to keep your membership.');
}

async function onSubscriptionDeleted(subscription) {
  const first = await ordersRepo.findByStripeSubscription(db, subscription.id);
  if (!first) return;
  await tell(first.user_id, 'subscription_cancelled', 'Your Tarawing subscription was cancelled',
    'Your subscription was cancelled and will not charge you again. A period you have paid for stays until it ends, unless it was refunded.');
}

async function onChargeRefunded(charge) {
  const order = charge.payment_intent ? await ordersRepo.findByStripeIntent(db, idOf(charge.payment_intent)) : null;
  if (!order || !['paid', 'refunded'].includes(order.status)) return;
  if (charge.refunded !== true) {
    if (order.status !== 'paid') return;
    await raisePaymentAlert(order, 'partial_refund', {
      subject: 'Part of a payment was refunded at Stripe',
      message: 'Part of this payment was refunded in Stripe. The order still counts as paid.',
      metadata: { refundedCents: charge.amount_refunded ?? null },
    });
    return;
  }
  if (order.status === 'paid') await applyRefund(order, { source: 'stripe' });
  if (!order.stripe_subscription_id) return;
  try {
    await stopSubscription(order.stripe_subscription_id);
  } catch (err) {
    await raisePaymentAlert(order, 'subscription', {
      subject: 'A refunded subscription is still running',
      message: 'This payment was refunded, but its subscription could not be stopped. Stripe will ask us to try again; if this alert repeats, cancel it in Stripe.',
      metadata: { subscriptionId: order.stripe_subscription_id },
    });
    // Not marked as done, so Stripe sends the event again.
    throw err;
  }
}

async function onDispute(dispute) {
  const order = dispute.payment_intent ? await ordersRepo.findByStripeIntent(db, idOf(dispute.payment_intent)) : null;
  await recordAuditEvent(db, {
    eventType: 'stripe.dispute', message: 'A customer disputed a card payment.', level: 'warn',
    target: order?.id || null, metadata: { reason: dispute.reason || null },
  });
  inBackground(emailAdmin(db, {
    subject: 'A card payment was disputed',
    lines: [order ? `Order ${orderReference(order.id)} was disputed (${dispute.reason || 'no reason given'}).` : 'A payment was disputed.',
      'Answer it in the Stripe dashboard. The order has not been changed here.'],
    path: '/admin/orders',
  }));
}

/** A payment that takes days (a bank debit) failed in the end: the order can be paid again. */
async function onAsyncPaymentFailed(session) {
  const order = await ordersRepo.findByStripeSession(db, session.id);
  if (order) await ordersRepo.clearStripeSession(db, order.id, session.id, now());
}

async function onSessionExpired(session) {
  const order = await ordersRepo.findByStripeSession(db, session.id);
  if (order) await ordersRepo.cancelPending(db, order.id, now());
}

const HANDLERS = {
  'checkout.session.completed': onSessionPaid,
  'checkout.session.async_payment_succeeded': onSessionPaid,
  'checkout.session.async_payment_failed': onAsyncPaymentFailed,
  'checkout.session.expired': onSessionExpired,
  'invoice.paid': onInvoicePaid,
  'invoice.payment_failed': onPaymentFailed,
  'customer.subscription.deleted': onSubscriptionDeleted,
  'charge.refunded': onChargeRefunded,
  'charge.dispute.created': onDispute,
};

/** Runs one verified event. A repeat of one already done does nothing; one that failed runs again. */
async function processEvent(event) {
  if (!event?.id || typeof event.type !== 'string') throw new HttpError(400, 'Not a Stripe event.');
  const at = now();
  await stripeEventsRepo.record(db, { id: event.id, type: event.type, at });
  if ((await stripeEventsRepo.find(db, event.id))?.processed_at) return { duplicate: true };
  const handler = HANDLERS[event.type];
  if (handler) await handler(event.data?.object || {}, event);
  await stripeEventsRepo.markProcessed(db, event.id, now());
  return { duplicate: false, handled: Boolean(handler) };
}

module.exports = { processEvent };

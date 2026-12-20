'use strict';
// What a verified Stripe event does. Stripe sends an event more than once and
// not always in order, so each handler can run again without harm: an order is
// changed only from the status it expects, and an event id is remembered.
const { db, id, now } = require('../db');
const ordersRepo = require('../repositories/orders');
const notificationsRepo = require('../repositories/notifications');
const stripeEventsRepo = require('../repositories/stripeEvents');
const usersRepo = require('../repositories/users');
const { HttpError } = require('../utils/http');
const { logger } = require('../utils/logger');
const { recordAuditEvent } = require('./auditService');
const { grantPurchase } = require('./membershipService');
const { emailAdmin, emailCustomer, inBackground } = require('./paymentNoticeService');
const { applyRefund, settleOrder } = require('./paymentVerificationService');
const { parseProductCode } = require('./paymentService');
const { orderReference } = require('./reportFlowService');

const idOf = (value) => (typeof value === 'string' ? value : value?.id || null);
const subscriptionOf = (invoice) => idOf(invoice.subscription) || idOf(invoice.parent?.subscription_details?.subscription);
const metadataOrderOf = (invoice) => (
  invoice.subscription_details?.metadata?.order_id || invoice.parent?.subscription_details?.metadata?.order_id || null
);

async function tell(userId, subject, message, path = '/membership') {
  await notificationsRepo.insertNotification(db, { id: id('ntf'), userId, type: 'payment', message, at: now() });
  inBackground(emailCustomer(db, userId, { subject, lines: [message], path }));
}

async function onSessionPaid(session) {
  const order = await ordersRepo.findByStripeSession(db, session.id)
    || (session.client_reference_id ? await ordersRepo.findById(db, session.client_reference_id) : null);
  // The order may not be saved yet: say so, and Stripe sends the event again.
  if (!order) throw new HttpError(404, 'No order for this payment yet.');
  if (!['paid', 'no_payment_required'].includes(session.payment_status)) return;

  const parsed = parseProductCode(order.product_code);
  if (!parsed) throw new HttpError(400, 'Unsupported order product.');
  if (session.customer && !(await usersRepo.findById(db, order.user_id))?.stripe_customer_id) {
    await usersRepo.setStripeCustomer(db, order.user_id, idOf(session.customer))
      .catch((err) => logger.warn('Could not save the Stripe customer', { err }));
  }
  await ordersRepo.setStripeIds(db, order.id, {
    subscriptionId: idOf(session.subscription), paymentIntent: idOf(session.payment_intent),
  });
  if (Number.isInteger(session.amount_total) && session.amount_total !== order.amount_cents) {
    inBackground(emailAdmin(db, {
      subject: `Card payment differs from order ${orderReference(order.id)}`,
      lines: [`Stripe took ${session.amount_total} cents; the order says ${order.amount_cents}.`], path: '/admin/orders',
    }));
  }
  try {
    await settleOrder({ ...order, status: order.status }, parsed, { gateway: true, channel: 'stripe' });
  } catch (err) {
    // Paid at Stripe but the order cannot take it (cancelled, refunded): a person has to look.
    if (!(err instanceof HttpError) || err.status >= 500) throw err;
    inBackground(emailAdmin(db, {
      subject: `A card payment needs a look: ${orderReference(order.id)}`,
      lines: [`Order ${orderReference(order.id)} was paid by card but is "${order.status}".`], path: '/admin/orders',
    }));
  }
}

async function onInvoicePaid(invoice) {
  const subscriptionId = subscriptionOf(invoice);
  if (!subscriptionId) return;
  const first = (await ordersRepo.findByStripeSubscription(db, subscriptionId))
    || (metadataOrderOf(invoice) ? await ordersRepo.findById(db, metadataOrderOf(invoice)) : null);
  if (!first) throw new HttpError(404, 'No order for this subscription yet.');
  const intent = idOf(invoice.payment_intent);

  if (invoice.billing_reason !== 'subscription_cycle') {
    // The first invoice: the checkout event pays the order; this keeps what refunds need.
    await ordersRepo.setStripeIds(db, first.id, { subscriptionId, paymentIntent: intent });
    return;
  }
  if (!(invoice.amount_paid > 0) || (await ordersRepo.findByStripeInvoice(db, invoice.id))) return;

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
  await tell(first.user_id, 'Your Tarawing renewal could not be charged',
    'We could not charge your card for the next membership period. Update your card from the Membership page to keep your membership.');
}

async function onSubscriptionDeleted(subscription) {
  const first = await ordersRepo.findByStripeSubscription(db, subscription.id);
  if (!first) return;
  await tell(first.user_id, 'Your Tarawing subscription was cancelled',
    'Your subscription was cancelled. Your membership stays until the end of the period you paid for.');
}

async function onChargeRefunded(charge) {
  const order = charge.payment_intent ? await ordersRepo.findByStripeIntent(db, idOf(charge.payment_intent)) : null;
  if (!order || order.status !== 'paid') return;
  if (charge.refunded === true) {
    await applyRefund(order, { source: 'stripe' });
    return;
  }
  inBackground(emailAdmin(db, {
    subject: `Partial refund at Stripe: ${orderReference(order.id)}`,
    lines: ['Part of this payment was refunded in Stripe. The order still counts as paid.'], path: '/admin/orders',
  }));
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

async function onSessionExpired(session) {
  const order = await ordersRepo.findByStripeSession(db, session.id);
  if (order) await ordersRepo.cancelPending(db, order.id, now());
}

const HANDLERS = {
  'checkout.session.completed': onSessionPaid,
  'checkout.session.async_payment_succeeded': onSessionPaid,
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

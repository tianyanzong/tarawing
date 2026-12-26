'use strict';
// A customer needs one membership. Ordering another plan is refused while one is
// still being paid for, because nothing is lost yet. A payment that was already
// made is always taken, and an admin is told to ask the customer.
const { db } = require('../db');
const ordersRepo = require('../repositories/orders');
const { HttpError } = require('../utils/http');
const { logger } = require('../utils/logger');
const { raisePaymentAlert } = require('./paymentAlertService');
const { orderReference } = require('./reportFlowService');
const { RENEWS_ALREADY, renewingSubscriptionsOfUser } = require('./stripeSubscriptionService');

/** The account's subscriptions that renew; none when Stripe cannot say, since a QR payment does not need Stripe. */
async function knownSubscriptions(userId) {
  try {
    return await renewingSubscriptionsOfUser(userId);
  } catch (err) {
    logger.warn('Could not check for a card subscription', { err, userId });
    return [];
  }
}

/** Before a membership is ordered. The order that is itself being checked can still be found again. */
async function refuseSecondMembership(userId, productCode) {
  const submitted = await ordersRepo.listSubmittedMemberships(db, userId);
  if (submitted.some((order) => order.product_code === productCode)) return;
  if (submitted.length) {
    throw new HttpError(409, 'A membership payment you submitted is being checked. You can choose another plan once that is done.');
  }
  if ((await knownSubscriptions(userId)).length) throw new HttpError(409, RENEWS_ALREADY);
}

/** After a membership payment was submitted: says so when it would be the customer's second. */
async function reportSecondMembership(order) {
  const other = (await ordersRepo.listSubmittedMemberships(db, order.user_id)).find((row) => row.id !== order.id);
  const subscriptions = (await knownSubscriptions(order.user_id)).map((sub) => sub.id);
  if (!other && !subscriptions.length) return;
  const reasons = [
    other && `The payment for another plan, ${orderReference(other.id)}, waits to be checked too.`,
    subscriptions.length && 'They have a card subscription that renews.',
  ].filter(Boolean);
  await raisePaymentAlert(order, 'two_memberships', {
    subject: 'A customer may have paid for two memberships',
    message: `The customer submitted a payment for this plan. ${reasons.join(' ')} Ask which one they want before you verify it.`,
    metadata: { ...(other ? { submittedOrderId: other.id } : {}), ...(subscriptions.length ? { subscriptions } : {}) },
  });
}

module.exports = { refuseSecondMembership, reportSecondMembership };

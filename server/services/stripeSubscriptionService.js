'use strict';
// Which card subscriptions will charge again, and stopping one. Stripe is asked
// each time: a customer cancels on Stripe's page, so a copy here would go stale.
const { db } = require('../db');
const stripeCustomersRepo = require('../repositories/stripeCustomers');
const { cancelSubscription, isMissing, listSubscriptions } = require('./stripeClient');
const { getStripeConfig } = require('./stripeSettingsService');

const RENEWS_ALREADY = 'You already have a card subscription that renews. Cancel it under "Manage card subscription" first; the period you paid for stays.';

const CHARGES_AGAIN = new Set(['active', 'trialing', 'past_due', 'unpaid', 'paused']);

/** The customer's subscriptions that will take money again. */
async function renewingSubscriptions(customerId) {
  if (!customerId) return [];
  try {
    const { data = [] } = await listSubscriptions(customerId);
    return data.filter((sub) => CHARGES_AGAIN.has(sub.status) && !sub.cancel_at_period_end && !sub.cancel_at);
  } catch (err) {
    if (isMissing(err)) return [];
    throw err;
  }
}

/** The account's customer in the mode the keys belong to. */
const currentCustomer = async (userId) => stripeCustomersRepo.find(db, userId, (await getStripeConfig()).mode === 'live');

const renewingSubscriptionsOfUser = async (userId) => renewingSubscriptions(await currentCustomer(userId));

/** Ends a subscription at once, so it never charges again. One that has already ended is fine. */
async function stopSubscription(subscriptionId) {
  try {
    await cancelSubscription(subscriptionId);
  } catch (err) {
    if (!isMissing(err)) throw err;
  }
}

module.exports = { RENEWS_ALREADY, currentCustomer, renewingSubscriptions, renewingSubscriptionsOfUser, stopSubscription };

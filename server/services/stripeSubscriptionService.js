'use strict';
// Which card subscriptions will charge again, and stopping one. Stripe is asked
// each time: a customer cancels on Stripe's page, so a copy here would go stale.
const { cancelSubscription, isMissing, listSubscriptions } = require('./stripeClient');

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

/** Ends a subscription at once, so it never charges again. One that has already ended is fine. */
async function stopSubscription(subscriptionId) {
  try {
    await cancelSubscription(subscriptionId);
  } catch (err) {
    if (!isMissing(err)) throw err;
  }
}

module.exports = { renewingSubscriptions, stopSubscription };

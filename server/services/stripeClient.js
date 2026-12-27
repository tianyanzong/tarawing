'use strict';
// The few Stripe API calls this site makes, over plain fetch (no SDK). The host
// is fixed; only a test run may point it at a local stand-in.
const { encodeForm } = require('../domain/stripe');
const { HttpError } = require('../utils/http');
const { logger } = require('../utils/logger');
const { getStripeConfig } = require('./stripeSettingsService');

const API_BASE = 'https://api.stripe.com';
// The shape of events and invoices this code reads; the webhook endpoint should use the same version.
const API_VERSION = '2024-06-20';
const TIMEOUT_MS = 10_000;

// Outside production a test may point the calls at a local stand-in; production cannot be redirected.
const apiBase = () => (process.env.NODE_ENV !== 'production' && process.env.STRIPE_API_BASE) || API_BASE;

async function call(method, path, params, { idempotencyKey } = {}) {
  const { secretKey } = await getStripeConfig();
  if (!secretKey) throw new HttpError(503, 'Card payments are not set up.');
  const headers = {
    Authorization: `Bearer ${secretKey}`,
    'Stripe-Version': API_VERSION,
  };
  let body;
  let url = `${apiBase()}${path}`;
  if (method === 'GET' || method === 'DELETE') {
    const query = encodeForm(params || {});
    if (query) url += `?${query}`;
  } else {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    body = encodeForm(params || {});
  }
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;

  let response;
  try {
    response = await fetch(url, { method, headers, body, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (err) {
    logger.error('Stripe could not be reached', { path, errName: err?.name });
    throw new HttpError(502, 'The card payment service could not be reached. Try again in a moment.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    // Stripe's own message is safe to show an admin, but it never carries a key.
    logger.warn('Stripe refused a request', { path, status: response.status, type: data?.error?.type, code: data?.error?.code });
    const refused = new HttpError(502, data?.error?.message || 'The card payment service refused the request.');
    refused.stripeCode = data?.error?.code;
    throw refused;
  }
  return data;
}

const createCheckoutSession = (params, idempotencyKey) => call('POST', '/v1/checkout/sessions', params, { idempotencyKey });
const getCheckoutSession = (sessionId) => call('GET', `/v1/checkout/sessions/${encodeURIComponent(sessionId)}`);
/** Closes a payment page that is still open; one already paid or closed is refused. */
const expireCheckoutSession = (sessionId) => call('POST', `/v1/checkout/sessions/${encodeURIComponent(sessionId)}/expire`);
/** A price reduction for one use, made for one order. */
const createCoupon = (params, idempotencyKey) => call('POST', '/v1/coupons', params, { idempotencyKey });
const createPortalSession = (params) => call('POST', '/v1/billing_portal/sessions', params);
const createRefund = (params, idempotencyKey) => call('POST', '/v1/refunds', params, { idempotencyKey });
const listSubscriptions = (customerId) => call('GET', '/v1/subscriptions', { customer: customerId, limit: 100 });
const cancelSubscription = (subscriptionId) => call('DELETE', `/v1/subscriptions/${encodeURIComponent(subscriptionId)}`);
const deleteCustomer = (customerId) => call('DELETE', `/v1/customers/${encodeURIComponent(customerId)}`);
/** A read-only call that proves the key works. */
const checkConnection = () => call('GET', '/v1/balance');
/** Whether Stripe refused because the object is not there (or has already ended). */
const isMissing = (err) => err?.stripeCode === 'resource_missing';

module.exports = {
  cancelSubscription, checkConnection, createCheckoutSession, createCoupon, createPortalSession, createRefund, deleteCustomer,
  expireCheckoutSession, getCheckoutSession, isMissing, listSubscriptions,
};

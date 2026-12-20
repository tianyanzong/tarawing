'use strict';
// Stripe, as pure calculation: checking a webhook's signature, the key shape for
// a mode, and the form encoding its API takes. No network, no clock (the time is
// an argument), no database.
const crypto = require('node:crypto');

/** Stripe refuses a charge below this (US$0.50). */
const MIN_CHARGE_CENTS = 50;
const MODES = ['test', 'live'];
const TOLERANCE_SECONDS = 300;

const hmac = (secret, payload, timestamp) => crypto
  .createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex');

/** The `Stripe-Signature` header for a payload; used by tests to play Stripe. */
const signPayload = (payload, secret, timestamp) => `t=${timestamp},v1=${hmac(secret, payload, timestamp)}`;

/**
 * True only for a header made with this secret, from this exact payload, no more
 * than `toleranceSeconds` from `nowSeconds` (so a captured request cannot be replayed later).
 */
function verifySignature({ payload, header, secret, nowSeconds, toleranceSeconds = TOLERANCE_SECONDS }) {
  if (typeof header !== 'string' || !secret) return false;
  const parts = header.split(',').map((part) => part.trim().split('='));
  const timestamp = Number(parts.find(([key]) => key === 't')?.[1]);
  if (!Number.isInteger(timestamp) || Math.abs(nowSeconds - timestamp) > toleranceSeconds) return false;
  const expected = Buffer.from(hmac(secret, Buffer.isBuffer(payload) ? payload.toString('utf8') : String(payload), timestamp), 'hex');
  return parts.filter(([key]) => key === 'v1').some(([, value]) => {
    const given = Buffer.from(value || '', 'hex');
    return given.length === expected.length && crypto.timingSafeEqual(given, expected);
  });
}

/** A secret or restricted key made for this mode (`sk_test_` for test, `sk_live_` for live). */
const keyMatchesMode = (key, mode) => (
  typeof key === 'string' && new RegExp(`^(sk|rk)_${mode}_[A-Za-z0-9]{8,}$`).test(key)
);

/** Stripe takes `a[b][0][c]=d` forms; this flattens nested objects and arrays into them. */
function toForm(value, prefix = '', pairs = []) {
  if (value === undefined || value === null) return pairs;
  if (typeof value === 'object') {
    for (const [key, inner] of Object.entries(value)) toForm(inner, prefix ? `${prefix}[${key}]` : key, pairs);
  } else {
    pairs.push([prefix, String(value)]);
  }
  return pairs;
}
const encodeForm = (params) => toForm(params).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');

module.exports = { MIN_CHARGE_CENTS, MODES, TOLERANCE_SECONDS, encodeForm, keyMatchesMode, signPayload, verifySignature };

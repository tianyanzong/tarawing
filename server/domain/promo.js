'use strict';
// Discount codes and personal coupons: what they take off, and when they may be used.
// Pure calculation; the counts and the time are given. A row of `promo_codes` is a "code"
// here whether somebody typed it or has it as their own coupon.
const crypto = require('node:crypto');
const { discountedCents } = require('./membership');
const { MIN_CHARGE_CENTS } = require('./stripe');

const PRODUCT_KINDS = ['detail', 'deep_insights', 'personal', 'consultation', 'membership'];
const HOUR_MS = 60 * 60 * 1000;
/** How long an unpaid order keeps its code and price. */
const HOLD_MS = 24 * HOUR_MS;
/** A Stripe page can be paid for 24 hours: the code outlasts it. */
const CARD_HOLD_MS = 25 * HOUR_MS;
/** The payment of a friend earns the reward once the refund period of the Terms is over. */
const REWARD_WAIT_DAYS = 7;
/** How long before the end of a coupon its owner is told. */
const EXPIRY_NOTICE_DAYS = 7;

function defaultPromotionSettings() {
  return {
    welcome: { enabled: true, amountOffCents: 500, minCents: 0, validMonths: 3 },
    referral: { enabled: true, amountOffCents: 500, minCents: 0, validMonths: 3, yearlyLimit: 100 },
  };
}

function productKindOf(productCode) {
  if (productCode === 'deep_insights_personal') return 'personal';
  return PRODUCT_KINDS.find((kind) => productCode === kind || productCode.startsWith(`${kind}_`)) || null;
}

const normaliseCode = (text) => String(text).replace(/\s+/g, '').toUpperCase();

/** No 0, 1, I or O, which are misread. */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = (length = 10) => Array.from({ length }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');

/** The same day some months on, or the last day of a shorter month. */
function monthsLater(iso, months) {
  const date = new Date(iso);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return date.toISOString();
}

/** What is paid with the code. A rest too small for a card payment is let go. */
function promoPrice(promo, listCents) {
  const cents = promo.percent_off !== null
    ? discountedCents(listCents, promo.percent_off) : Math.max(0, listCents - promo.amount_off_cents);
  return cents < MIN_CHARGE_CENTS ? 0 : cents;
}

const usd = (cents) => `$${(cents / 100).toFixed(2)}`;
const refusal = (reason, message) => ({ reason, message });

/** Why a code cannot be used, whatever for: `{ reason, message }`, or null. */
function codeRefusal(promo, { userId, at }) {
  // The coupon of somebody else is answered like a code that is not there, so nobody can find out about it.
  const others = promo && promo.user_id !== userId && (promo.user_id || promo.kind === 'personal');
  if (!promo || others) return refusal('unknown', 'We do not know this code. Check it and try again.');
  if (promo.status !== 'active' || at >= promo.ends_at) return refusal('ended', 'This code has ended.');
  if (at < promo.starts_at) return refusal('not_started', 'This code cannot be used yet.');
  return null;
}

/** Why a code cannot be used for this order: `{ reason, message }`, or null. */
function promoRefusal(promo, {
  userId, kind, listCents, regularCents, liveUses, userUses, firstOrder, at,
}) {
  const general = codeRefusal(promo, { userId, at });
  if (general) return general;
  if (promo.products && !promo.products.includes(kind)) return refusal('product', 'This code is not for this product.');
  if (listCents < promo.min_cents) return refusal('minimum', `This code is for products of ${usd(promo.min_cents)} or more.`);
  if (promo.once_per_user && userUses > 0) return refusal('used', 'You have already used this code.');
  if (promo.max_uses !== null && liveUses >= promo.max_uses) return refusal('used_up', 'This code has been used up.');
  if (promo.source === 'welcome' && !firstOrder) return refusal('first_order', 'This coupon is for your first order only.');
  if (promoPrice(promo, listCents) >= regularCents) {
    return refusal('no_gain', 'You already pay this price or less, so the code was not used.');
  }
  return null;
}

module.exports = {
  CARD_HOLD_MS, EXPIRY_NOTICE_DAYS, HOLD_MS, PRODUCT_KINDS, REWARD_WAIT_DAYS, codeRefusal, defaultPromotionSettings, monthsLater, newCode,
  normaliseCode, productKindOf, promoPrice, promoRefusal,
};

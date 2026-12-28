'use strict';
// Tells customers in the app that a coupon they can still use is about to end. Each coupon
// once; those of one customer that come due together share a notice.
const { db, id, now } = require('../db');
const { EXPIRY_NOTICE_DAYS } = require('../domain/promo');
const notificationsRepo = require('../repositories/notifications');
const promosRepo = require('../repositories/promos');
const { logger } = require('../utils/logger');
const { offerText } = require('./couponService');

const DAY_MS = 24 * 60 * 60 * 1000;
const daysFrom = (iso, days) => new Date(Date.parse(iso) + days * DAY_MS).toISOString();

function messageFor(coupons) {
  const [first] = coupons;
  const day = first.ends_at.slice(0, 10);
  return coupons.length === 1
    ? `Your coupon of ${offerText({ percentOff: first.percent_off, amountOffCents: first.amount_off_cents })} ends on ${day}. Find it under Coupons in your dashboard.`
    : `${coupons.length} of your coupons end soon, the first on ${day}. Find them under Coupons in your dashboard.`;
}

async function tellOfEndingCoupons(at = now()) {
  await db.tx(async (tx) => {
    // One given less than a week ago is left out: its owner has only just seen the date.
    const ending = await promosRepo.markEnding(tx, {
      at, until: daysFrom(at, EXPIRY_NOTICE_DAYS), givenBy: daysFrom(at, -EXPIRY_NOTICE_DAYS),
    });
    const byOwner = Map.groupBy(ending.sort((a, b) => a.ends_at.localeCompare(b.ends_at)), (coupon) => coupon.user_id);
    for (const [userId, coupons] of byOwner) {
      await notificationsRepo.insertNotification(tx, { id: id('ntf'), userId, type: 'coupon', message: messageFor(coupons), at });
    }
  });
}

async function tellQuietly() {
  try {
    await tellOfEndingCoupons();
  } catch (err) {
    logger.error('Could not look for coupons that are about to end', { err });
  }
}

module.exports = { tellOfEndingCoupons, tellQuietly };

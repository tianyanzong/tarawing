'use strict';
// Tells customers in the app that a coupon they can still use is about to end. Each coupon
// once; those of one customer that come due together share a notice.
const { db, now } = require('../db');
const { EXPIRY_NOTICE_DAYS } = require('../domain/promo');
const promosRepo = require('../repositories/promos');
const { logger } = require('../utils/logger');
const { offerText } = require('./couponService');
const { NOTICE_LINK, sendNotice } = require('./notificationService');

const DAY_MS = 24 * 60 * 60 * 1000;
const daysFrom = (iso, days) => new Date(Date.parse(iso) + days * DAY_MS).toISOString();

function tellOwner(tx, userId, coupons, at) {
  const [first] = coupons;
  const about = { userId, link: NOTICE_LINK.coupons, at };
  const endsOn = first.ends_at.slice(0, 10);
  if (coupons.length > 1) {
    return sendNotice(tx, 'coupons_ending', { ...about, variables: { count: coupons.length, ends_on: endsOn } });
  }
  const offer = offerText({ percentOff: first.percent_off, amountOffCents: first.amount_off_cents });
  return sendNotice(tx, 'coupon_ending', { ...about, variables: { offer, ends_on: endsOn } });
}

async function tellOfEndingCoupons(at = now()) {
  await db.tx(async (tx) => {
    // One given less than a week ago is left out: its owner has only just seen the date.
    const ending = await promosRepo.markEnding(tx, {
      at, until: daysFrom(at, EXPIRY_NOTICE_DAYS), givenBy: daysFrom(at, -EXPIRY_NOTICE_DAYS),
    });
    const byOwner = Map.groupBy(ending.sort((a, b) => a.ends_at.localeCompare(b.ends_at)), (coupon) => coupon.user_id);
    for (const [userId, coupons] of byOwner) await tellOwner(tx, userId, coupons, at);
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

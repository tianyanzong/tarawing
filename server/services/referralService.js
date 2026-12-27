'use strict';
// Inviting friends. A friend counts only when their account is opened with the invitation;
// the inviter gets a coupon once a real payment of the friend is seven days old, which is
// when the refund period of the Terms is over, and has not been refunded.
const { db, id, now } = require('../db');
const { REWARD_WAIT_DAYS, newCode, normaliseCode } = require('../domain/promo');
const notificationsRepo = require('../repositories/notifications');
const referralsRepo = require('../repositories/referrals');
const usersRepo = require('../repositories/users');
const { logger } = require('../utils/logger');
const { insertAutomatic, listCoupons, offerText } = require('./couponService');
const { emailCustomer, inBackground } = require('./paymentNoticeService');
const { getPromotionSettings } = require('./promotionService');

const DAY_MS = 24 * 60 * 60 * 1000;
const daysBefore = (iso, days) => new Date(Date.parse(iso) - days * DAY_MS).toISOString();

/** Part of opening an account. An invitation nobody knows is passed over: it must not stop a registration. */
async function recordInvitation(tx, { friendId, invite, at }) {
  if (!invite || !(await getPromotionSettings(tx)).referral.enabled) return;
  const inviter = await referralsRepo.findInviter(tx, normaliseCode(invite));
  if (inviter && inviter.id !== friendId) await referralsRepo.insert(tx, { friendId, inviterId: inviter.id, at });
}

/** Made when it is first looked at. */
async function inviteCodeOf(userId) {
  const existing = await referralsRepo.getInviteCode(db, userId);
  if (existing) return existing;
  await referralsRepo.setInviteCode(db, userId, newCode());
  return referralsRepo.getInviteCode(db, userId);
}

/** What the coupons page shows: the customer's coupons, their invitation, and what came of it. */
async function getCouponPage(userId) {
  const [coupons, { referral }] = await Promise.all([listCoupons(userId), getPromotionSettings()]);
  const [friends, counts] = await Promise.all([
    referralsRepo.listForInviter(db, userId), referralsRepo.countForInviter(db, userId),
  ]);
  return {
    coupons,
    invite: {
      enabled: referral.enabled, code: referral.enabled ? await inviteCodeOf(userId) : null,
      reward_cents: referral.amountOffCents, wait_days: REWARD_WAIT_DAYS, yearly_limit: referral.yearlyLimit, ...counts, friends,
    },
  };
}

/** Gives one inviter the coupon for one friend; whatever happens at the same moment, only once. */
async function reward({ friend_id: friendId, inviter_id: inviterId }, terms, at) {
  return db.tx(async (tx) => {
    // Rewards of one inviter wait for each other, so the yearly limit holds.
    await usersRepo.lock(tx, inviterId);
    const given = await referralsRepo.countRewardedSince(tx, inviterId, daysBefore(at, 365));
    if (given >= terms.yearlyLimit) {
      await referralsRepo.decide(tx, friendId, { status: 'over_limit', at });
      return false;
    }
    if (!(await referralsRepo.decide(tx, friendId, { status: 'rewarded', at })).rowCount) return false;
    const promoId = await insertAutomatic(tx, { userId: inviterId, source: 'referral', name: 'Invitation reward', terms, at });
    await referralsRepo.setReward(tx, friendId, promoId);
    await notificationsRepo.insertNotification(tx, {
      id: id('ntf'), userId: inviterId, type: 'coupon',
      message: `Thank you for inviting a friend. You have a coupon of ${offerText(terms)}: find it under Coupons in your dashboard.`, at,
    });
    return true;
  });
}

/** Looks for payments that have passed their seven days. Returns how many rewards were given. */
async function giveDueRewards(at = now()) {
  const { referral } = await getPromotionSettings();
  if (!referral.enabled) return 0;
  let given = 0;
  for (const due of await referralsRepo.listDue(db, daysBefore(at, REWARD_WAIT_DAYS))) {
    if (!(await reward(due, referral, at))) continue;
    given += 1;
    inBackground(emailCustomer(db, due.inviter_id, {
      subject: 'A coupon for inviting a friend',
      lines: [`Thank you for inviting a friend to Tarawing. You have a coupon of ${offerText(referral)}.`], path: '/dashboard?tab=coupons',
    }));
  }
  return given;
}

async function giveDueRewardsQuietly() {
  try {
    await giveDueRewards();
  } catch (err) {
    logger.error('Could not give invitation rewards', { err });
  }
}

module.exports = { getCouponPage, giveDueRewards, giveDueRewardsQuietly, recordInvitation };

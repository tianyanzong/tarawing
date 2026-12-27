'use strict';
// The coupons of one customer: what they have, adding a code they were given, and what an
// admin gives or cancels. A coupon can be used by its owner only.
const { db, id, now } = require('../db');
const { codeRefusal, monthsLater, newCode, normaliseCode } = require('../domain/promo');
const notificationsRepo = require('../repositories/notifications');
const promosRepo = require('../repositories/promos');
const referralsRepo = require('../repositories/referrals');
const usersRepo = require('../repositories/users');
const { HttpError } = require('../utils/http');
const { recordAuditEvent } = require('./auditService');
const { getPromotionSettings, periodOf, stateOf } = require('./promotionService');

const usd = (cents) => `$${(cents / 100).toFixed(2)}`;
const offerText = ({ percentOff, amountOffCents }) => (percentOff ? `${percentOff}% off` : `${usd(amountOffCents)} off`);

/** One coupon as its owner and an admin see it. */
function shownCoupon(row, at) {
  const paid = row.order_status === 'paid';
  const waiting = Boolean(row.order_id) && !paid;
  return {
    id: row.id, code: row.code, name: row.name, source: row.source, percent_off: row.percent_off, amount_off_cents: row.amount_off_cents,
    min_cents: row.min_cents, products: row.products, starts_at: row.starts_at, ends_at: row.ends_at, created_at: row.created_at,
    // Used, or kept by an order that is not settled yet; otherwise where the coupon itself stands.
    state: paid ? 'used' : waiting ? 'on_order' : stateOf(row, at),
    order_id: row.order_id, used_at: row.used_at,
  };
}

async function listCoupons(userId) {
  const at = now();
  return (await promosRepo.listForUser(db, userId, at)).map((row) => shownCoupon(row, at));
}

/** A code for one person becomes the coupon of the first account that enters it. */
async function addCode(userId, { code }) {
  const promo = await promosRepo.findByCode(db, normaliseCode(code));
  const refusal = codeRefusal(promo, { userId, at: now() });
  if (refusal) throw new HttpError(refusal.reason === 'unknown' ? 404 : 400, refusal.message);
  if (promo.kind === 'site') throw new HttpError(400, 'This code is for everybody: enter it when you pay.');
  if (promo.user_id !== userId) {
    const { rowCount } = await promosRepo.claim(db, promo.id, userId, now());
    if (!rowCount) throw new HttpError(404, 'We do not know this code. Check it and try again.');
  }
  return listCoupons(userId);
}

/** A coupon the site gives by itself, with the terms an admin set for its kind. */
const insertAutomatic = async (tx, { userId, source, name, terms, at }) => {
  const promoId = id('prm');
  await promosRepo.insert(tx, {
    id: promoId, code: newCode(), kind: 'personal', source, name, amountOffCents: terms.amountOffCents, minCents: terms.minCents,
    userId, maxUses: 1, startsAt: at, endsAt: monthsLater(at, terms.validMonths), at,
  });
  return promoId;
};

/** Part of opening an account: `tx` is the transaction that adds it. */
async function giveWelcome(tx, userId, at) {
  const { welcome } = await getPromotionSettings(tx);
  if (welcome.enabled) await insertAutomatic(tx, { userId, source: 'welcome', name: 'New customer', terms: welcome, at });
}

async function requireUser(userId) {
  if (!(await usersRepo.findContactById(db, userId))) throw new HttpError(404, 'User not found.');
}

/** What an admin sees of a customer's coupons and invitations. */
async function getForAdmin(userId) {
  await requireUser(userId);
  const [coupons, invitedBy, invited] = await Promise.all([
    listCoupons(userId), referralsRepo.findInviterOf(db, userId), referralsRepo.countForInviter(db, userId),
  ]);
  return { coupons, invited_by: invitedBy, invited };
}

async function giveByAdmin(userId, input, admin) {
  await requireUser(userId);
  const at = now();
  const period = periodOf(input, at);
  const promoId = id('prm');
  await db.tx(async (tx) => {
    await promosRepo.insert(tx, {
      id: promoId, code: newCode(), kind: 'personal', name: input.name, percentOff: input.percentOff ?? null,
      amountOffCents: input.amountOffCents ?? null, minCents: input.minCents, products: input.products?.length ? input.products : null,
      userId, maxUses: 1, ...period, createdBy: admin.id, at,
    });
    await notificationsRepo.insertNotification(tx, {
      id: id('ntf'), userId, type: 'coupon',
      message: `You have a new coupon: ${offerText(input)}, until ${period.endsAt.slice(0, 10)}. Find it under Coupons in your dashboard.`, at,
    });
    await recordAuditEvent(tx, {
      eventType: 'coupon.give', message: `Gave a coupon of ${offerText(input)}.`, admin, target: userId,
      metadata: { couponId: promoId, name: input.name, ...period },
    });
  });
  return getForAdmin(userId);
}

/** An order that already keeps the coupon may still be paid at the price it shows. */
async function cancelByAdmin(userId, couponId, admin) {
  const { rowCount } = await promosRepo.endForUser(db, couponId, userId, now());
  if (!rowCount) throw new HttpError(404, 'This customer has no such coupon that can be cancelled.');
  await recordAuditEvent(db, {
    eventType: 'coupon.cancel', message: 'Cancelled a coupon.', admin, target: userId, metadata: { couponId },
  });
  return getForAdmin(userId);
}

module.exports = { addCode, cancelByAdmin, getForAdmin, giveByAdmin, giveWelcome, insertAutomatic, listCoupons, offerText };

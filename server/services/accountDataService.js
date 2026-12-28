'use strict';
// What a customer can do with everything kept about them: take a copy, or have
// it removed. Payment records stay, without a name on them.
const crypto = require('crypto');
const { db, now } = require('../db');
const accountDataRepo = require('../repositories/accountData');
const ordersRepo = require('../repositories/orders');
const stripeCustomersRepo = require('../repositories/stripeCustomers');
const usersRepo = require('../repositories/users');
const { HttpError } = require('../utils/http');
const { logger } = require('../utils/logger');
const { comparePassword, hashPassword } = require('../utils/passwords');
const { openSessions } = require('./sessionService');
const { closePaymentPages, refuseOpenPages } = require('./stripeCheckoutService');
const { deleteCustomer, isMissing } = require('./stripeClient');
const { getStripeConfig } = require('./stripeSettingsService');

async function exportData(user) {
  const [profile, readings, orders, consultations, memberships, notifications, refundRequests, coupons, invitations, sessions] = await Promise.all([
    usersRepo.findProfileById(db, user.id),
    accountDataRepo.listReadings(db, user.id),
    accountDataRepo.listOrders(db, user.id),
    accountDataRepo.listConsultations(db, user.id),
    accountDataRepo.listMemberships(db, user.id),
    accountDataRepo.listNotifications(db, user.id),
    accountDataRepo.listRefundRequests(db, user.id),
    accountDataRepo.listCoupons(db, user.id),
    accountDataRepo.listInvitations(db, user.id),
    openSessions(user.id),
  ]);
  // The Stripe customer number only; card details are never held here.
  const [card] = await stripeCustomersRepo.listForUser(db, user.id);
  return {
    exportedAt: now(), profile, readings, orders, consultations, memberships, notifications, refundRequests, coupons, invitations,
    signIns: sessions.map(({ id: _id, ...session }) => session),
    cardCustomer: card?.customer_id || null,
  };
}

/** Throws while a payment is being checked or a paid report is still to come. */
function refuseWhileOwed(orders) {
  if (orders.some((o) => o.status.endsWith('_tobepaid'))) {
    throw new HttpError(409, 'A payment is being verified. You can delete your account afterwards.');
  }
  if (orders.some((o) => o.refund_requested)) {
    throw new HttpError(409, 'Your refund request is still open. Withdraw it, or wait for our answer, before you delete your account.');
  }
  if (orders.some((o) => o.status === 'paid' && o.consultation_pending)) {
    throw new HttpError(409, 'Your paid question is still waiting for an answer. You can delete your account once it is answered.');
  }
  const owed = orders.filter((o) => o.status === 'paid' && o.product_code.startsWith('deep_insights_') && !o.delivered);
  if (owed.some((o) => o.followup_pending)) {
    throw new HttpError(409, 'Your follow-up question is still being answered. You can delete your account once the answer arrives.');
  }
  if (owed.length) {
    throw new HttpError(409, 'Your paid Deep Insights report is still being prepared. You can delete your account once it arrives.');
  }
}

const cardProblem = () => new HttpError(409, 'Your card subscription could not be cancelled just now. Try deleting your account again in a moment.');

/**
 * Removes the account's Stripe customers, which ends any card subscription. If that
 * fails the account stays, so nobody is charged for one they cannot see.
 */
async function removeCards(userId) {
  const cards = await stripeCustomersRepo.listForUser(db, userId);
  if (!cards.length) return;
  const live = (await getStripeConfig()).mode === 'live';
  for (const { customer_id: customerId, livemode } of cards) {
    if (livemode === live) {
      try {
        await deleteCustomer(customerId);
      } catch (err) {
        // Already gone at Stripe, perhaps by an earlier try that ended halfway.
        if (!isMissing(err)) throw cardProblem();
      }
    } else if (livemode) {
      // The keys in use cannot end a live subscription.
      logger.error('An account with a live Stripe customer cannot be deleted while Stripe is in test mode', { userId });
      throw cardProblem();
    }
    // Forgotten at once, so nothing refers to it whatever happens next.
    await stripeCustomersRepo.remove(db, customerId);
  }
}

async function deleteAccount(user, currentPassword) {
  if (!(await comparePassword(currentPassword, user.password))) {
    throw new HttpError(400, 'Current password is incorrect.');
  }
  // Nobody can sign in with it: the value behind the hash is thrown away.
  const unusable = await hashPassword(crypto.randomBytes(32).toString('hex'));

  await db.tx(async (tx) => {
    // The lock submitting a payment takes, so neither slips past the other.
    await accountDataRepo.lockReadings(tx, user.id);
    refuseWhileOwed(await accountDataRepo.listOrderStates(tx, user.id));
    // From here nothing can be bought (see requireActive), so what was checked stays true.
    await usersRepo.setDeletingAt(tx, user.id, now());
  });
  try {
    // Stripe may take ten seconds: no transaction is open meanwhile.
    await closePaymentPages(await ordersRepo.listUnpaidOfUser(db, user.id));
    await removeCards(user.id);
    await removeRows(user.id, unusable);
  } catch (err) {
    await usersRepo.setDeletingAt(db, user.id, null)
      .catch((undoErr) => logger.error('Could not reopen an account that was not deleted', { err: undoErr, userId: user.id }));
    throw err;
  }
}

async function removeRows(userId, unusable) {
  await db.tx(async (tx) => {
    await accountDataRepo.lockReadings(tx, userId);
    refuseWhileOwed(await accountDataRepo.listOrderStates(tx, userId));
    refuseOpenPages(await ordersRepo.lockUnpaidOfUser(tx, userId));
    // A card payment that finished meanwhile brought a new customer number.
    if ((await stripeCustomersRepo.listForUser(tx, userId)).length) throw cardProblem();
    await accountDataRepo.deleteConsultations(tx, userId);
    if (!(await ordersRepo.countFinancial(tx, userId)).c) {
      await usersRepo.deleteById(tx, userId);
      return;
    }
    await accountDataRepo.stripToPayments(tx, userId);
    await accountDataRepo.anonymise(tx, userId, unusable, now());
  });
}

module.exports = { deleteAccount, exportData };

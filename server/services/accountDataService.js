'use strict';
// What a customer can do with everything kept about them: take a copy, or have
// it removed. Payment records stay, without a name on them.
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { db, now } = require('../db');
const accountDataRepo = require('../repositories/accountData');
const ordersRepo = require('../repositories/orders');
const usersRepo = require('../repositories/users');
const { HttpError } = require('../utils/http');
const { deleteCustomer } = require('./stripeClient');

async function exportData(user) {
  const [profile, readings, orders, consultations, memberships, notifications] = await Promise.all([
    usersRepo.findProfileById(db, user.id),
    accountDataRepo.listReadings(db, user.id),
    accountDataRepo.listOrders(db, user.id),
    accountDataRepo.listConsultations(db, user.id),
    accountDataRepo.listMemberships(db, user.id),
    accountDataRepo.listNotifications(db, user.id),
  ]);
  // The Stripe customer number only; card details are never held here.
  const card = await usersRepo.findById(db, user.id);
  return {
    exportedAt: now(), profile, readings, orders, consultations, memberships, notifications,
    cardCustomer: card?.stripe_customer_id || null,
  };
}

/** Throws while a payment is being checked or a paid report is still to come. */
function refuseWhileOwed(orders) {
  if (orders.some((o) => o.status.endsWith('_tobepaid'))) {
    throw new HttpError(409, 'A payment is being verified. You can delete your account afterwards.');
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

async function deleteAccount(user, currentPassword) {
  if (!(await bcrypt.compare(currentPassword, user.password))) {
    throw new HttpError(400, 'Current password is incorrect.');
  }
  // Nobody can sign in with it: the value behind the hash is thrown away.
  const unusable = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);

  await db.tx(async (tx) => {
    // The lock submitting a payment takes, so neither slips past the other.
    await accountDataRepo.lockReadings(tx, user.id);
    refuseWhileOwed(await accountDataRepo.listOrderStates(tx, user.id));
    // Removing the Stripe customer ends any card subscription. If that fails the account stays, so nobody is charged for one they cannot see.
    const card = await usersRepo.findById(tx, user.id);
    if (card?.stripe_customer_id) {
      try {
        await deleteCustomer(card.stripe_customer_id);
      } catch {
        throw new HttpError(409, 'Your card subscription could not be cancelled just now. Try deleting your account again in a moment.');
      }
    }
    await accountDataRepo.deleteConsultations(tx, user.id);
    if (!(await ordersRepo.countFinancial(tx, user.id)).c) {
      await usersRepo.deleteById(tx, user.id);
      return;
    }
    await accountDataRepo.stripToPayments(tx, user.id);
    await accountDataRepo.anonymise(tx, user.id, unusable, now());
  });
}

module.exports = { deleteAccount, exportData };

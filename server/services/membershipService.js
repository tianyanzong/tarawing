'use strict';
// Who is an advanced or VIP member right now, and how that starts and ends.
const { db, id, now } = require('../db');
const { LEVELS, PERIOD_DAYS } = require('../domain/membership');
const membershipsRepo = require('../repositories/memberships');
const notificationsRepo = require('../repositories/notifications');
const usersRepo = require('../repositories/users');
const { HttpError } = require('../utils/http');
const { logger } = require('../utils/logger');
const { recordAuditEvent } = require('./auditService');
const { getMembershipSettings } = require('./membershipSettingsService');
const { emailCustomer, inBackground } = require('./paymentNoticeService');

const DAY_MS = 24 * 60 * 60 * 1000;
const REMINDER_DAYS = 7;
const addDays = (iso, days) => new Date(Date.parse(iso) + days * DAY_MS).toISOString();
const dayOf = (iso) => iso.slice(0, 10);
const LEVEL_NAME = { advanced: 'Advanced', vip: 'VIP' };

async function levelOf(userId, database = db, atIso = now()) {
  const active = await membershipsRepo.activeFor(database, userId, atIso);
  return active && LEVELS.includes(active.level) ? active.level : 'normal';
}

async function getStatus(userId, database = db) {
  const at = now();
  const [active, settings, trial] = await Promise.all([
    membershipsRepo.activeFor(database, userId, at),
    getMembershipSettings(database),
    membershipsRepo.hasTrial(database, userId),
  ]);
  return {
    level: active ? active.level : 'normal',
    endsAt: active ? active.ends_at : null,
    source: active ? active.source : null,
    trialUsed: Boolean(trial),
    trialDays: settings.trialDays,
    trialLevel: settings.trialLevel,
    plans: settings.plans,
  };
}

/** A renewal of the same level begins when the current period ends. */
async function nextPeriod(database, userId, level, days, atIso) {
  const startsAt = await membershipsRepo.latestEnd(database, userId, level, atIso);
  return { startsAt, endsAt: addDays(startsAt, days) };
}

async function startTrial(userId) {
  const settings = await getMembershipSettings(db);
  const at = now();
  const used = new HttpError(400, 'The free trial has been used.');
  if (await membershipsRepo.hasTrial(db, userId)) throw used;
  try {
    await membershipsRepo.insert(db, {
      id: id('mem'), userId, level: settings.trialLevel, source: 'trial',
      startsAt: at, endsAt: addDays(at, settings.trialDays), at,
    });
  } catch (error) {
    // The other of two requests that arrived together got there first.
    if (error.code === '23505') throw used;
    throw error;
  }
  await notificationsRepo.insertNotification(db, {
    id: id('ntf'), userId, type: 'membership',
    message: `Your ${settings.trialDays}-day ${LEVEL_NAME[settings.trialLevel]} trial has started.`, at,
  });
  return getStatus(userId);
}

/** Called inside the transaction that marks a membership order paid. */
async function grantPurchase(tx, order) {
  const [, level, period] = order.product_code.split('_');
  if (!LEVEL_NAME[level] || !PERIOD_DAYS[period]) throw new Error(`Not a membership order: ${order.product_code}`);
  const at = now();
  const { startsAt, endsAt } = await nextPeriod(tx, order.user_id, level, PERIOD_DAYS[period], at);
  await membershipsRepo.insert(tx, {
    id: id('mem'), userId: order.user_id, level, source: 'purchase', startsAt, endsAt, orderId: order.id, at,
  });
  const message = `Your ${LEVEL_NAME[level]} membership is active until ${dayOf(endsAt)}.`;
  await notificationsRepo.insertNotification(tx, {
    id: id('ntf'), userId: order.user_id, type: 'membership', message, at,
  });
  return { level, endsAt, message };
}

async function grantByAdmin({ userId, level, days }, admin) {
  if (!(await usersRepo.findById(db, userId))) throw new HttpError(404, 'User not found.');
  const at = now();
  const { startsAt, endsAt } = await nextPeriod(db, userId, level, days, at);
  await membershipsRepo.insert(db, {
    id: id('mem'), userId, level, source: 'admin', startsAt, endsAt, at,
  });
  await notificationsRepo.insertNotification(db, {
    id: id('ntf'), userId, type: 'membership',
    message: `You have been given ${LEVEL_NAME[level]} membership until ${dayOf(endsAt)}.`, at,
  });
  await recordAuditEvent(db, {
    eventType: 'membership.grant', message: `Gave ${days} days of ${level} membership.`,
    admin, target: userId, metadata: { level, days },
  });
  return getStatus(userId);
}

function notify(userId, type, message, subject, at) {
  inBackground(emailCustomer(db, userId, { subject, lines: [message], path: '/membership' }));
  return notificationsRepo.insertNotification(db, { id: id('ntf'), userId, type, message, at });
}

/** Tells members whose membership is about to end, and those whose has. Each once. */
async function maintain(atIso = now()) {
  for (const row of await membershipsRepo.dueForReminder(db, atIso, addDays(atIso, REMINDER_DAYS))) {
    if (!(await membershipsRepo.markReminded(db, row.id, atIso)).rowCount) continue;
    await notify(
      row.user_id, 'membership.reminder',
      `Your ${LEVEL_NAME[row.level]} membership ends on ${dayOf(row.ends_at)}.`,
      'Your Tarawing membership ends soon', atIso,
    );
  }
  for (const row of await membershipsRepo.dueForExpiry(db, atIso)) {
    if (!(await membershipsRepo.markExpired(db, row.id, atIso)).rowCount) continue;
    // Another period may carry on: then nothing has ended for the customer.
    if (await membershipsRepo.activeFor(db, row.user_id, atIso)) continue;
    await notify(
      row.user_id, 'membership.expired',
      `Your ${LEVEL_NAME[row.level]} membership has ended. You are back on the Normal level.`,
      'Your Tarawing membership has ended', atIso,
    );
  }
}

async function maintainQuietly() {
  try {
    await maintain();
  } catch (err) {
    logger.error('Could not update memberships', { err });
  }
}

module.exports = {
  getStatus, grantByAdmin, grantPurchase, levelOf, maintain, maintainQuietly, startTrial,
};

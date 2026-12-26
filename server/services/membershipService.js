'use strict';
// Who is an advanced or VIP member right now, and how that starts and ends.
const { db, id, now } = require('../db');
const { LEVELS, PAID_LEVELS, PERIOD_DAYS, trialReminderDays } = require('../domain/membership');
const { seesRevenue } = require('../domain/revenue');
const membershipsRepo = require('../repositories/memberships');
const notificationsRepo = require('../repositories/notifications');
const usersRepo = require('../repositories/users');
const { HttpError } = require('../utils/http');
const { logger } = require('../utils/logger');
const { recordAuditEvent } = require('./auditService');
const { getMembershipSettings } = require('./membershipSettingsService');
const { emailNotVerified, needsVerifiedEmail } = require('./verifiedEmailService');
const { emailCustomerFromTemplate, inBackground } = require('./paymentNoticeService');

const DAY_MS = 24 * 60 * 60 * 1000;
const REMINDER_DAYS = 7;
const addDays = (iso, days) => new Date(Date.parse(iso) + days * DAY_MS).toISOString();
const dayOf = (iso) => iso.slice(0, 10);
const LEVEL_NAME = { advanced: 'Advanced', vip: 'VIP' };
const usd = (cents) => `$${(cents / 100).toFixed(2)}`;

/** The prices a lapsing member is shown, from the admin's own plans. */
const planSummary = (settings) => PAID_LEVELS.map((level) => (
  `${LEVEL_NAME[level]}: ${usd(settings.plans[level].monthlyCents)} a month or ${usd(settings.plans[level].yearlyCents)} a year`
)).join('\n');

/** `{ level, trial }`: `trial` while the level is only being tried and no plan was bought or given. */
async function standingOf(userId, database = db, atIso = now()) {
  const active = await membershipsRepo.activeFor(database, userId, atIso);
  return active && LEVELS.includes(active.level)
    ? { level: active.level, trial: active.trial_only } : { level: 'normal', trial: false };
}

const levelOf = async (userId, database, atIso) => (await standingOf(userId, database, atIso)).level;

async function getStatus(userId, database = db) {
  const at = now();
  const [active, settings, trial, rows, user] = await Promise.all([
    membershipsRepo.activeFor(database, userId, at),
    getMembershipSettings(database),
    membershipsRepo.hasTrial(database, userId),
    membershipsRepo.listWithRenewal(database, userId),
    usersRepo.findById(database, userId),
  ]);
  const periods = rows.map((row) => ({
    level: row.level, source: row.source, startsAt: row.starts_at, endsAt: row.ends_at,
    current: row.id === active?.id, cardRenewal: Boolean(row.card_renewal),
  }));
  return {
    periods,
    autoRenews: periods.some((period) => period.current && period.cardRenewal),
    level: active ? active.level : 'normal',
    // Whole days left of a running trial, at least 1; null when no trial is running.
    trialDaysLeft: active?.source === 'trial'
      ? Math.max(1, Math.ceil((Date.parse(active.ends_at) - Date.parse(at)) / DAY_MS)) : null,
    endsAt: active ? active.ends_at : null,
    source: active ? active.source : null,
    trialUsed: Boolean(trial),
    trialNeedsEmail: !trial && await needsVerifiedEmail(user, database),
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
  if (await needsVerifiedEmail(await usersRepo.findById(db, userId), db)) throw emailNotVerified('Confirm your email address to start the free trial.');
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

/** The in-app notice, and the email worded by the admin's template of this kind. */
function notify(userId, type, message, emailKind, variables, at) {
  inBackground(emailCustomerFromTemplate(db, userId, emailKind, variables, '/membership'));
  return notificationsRepo.insertNotification(db, { id: id('ntf'), userId, type, message, at });
}

/** Tells members whose membership is about to end, and those whose has. Each once. */
async function maintain(atIso = now()) {
  const settings = await getMembershipSettings(db);
  const summary = planSummary(settings);
  const trialEnd = addDays(atIso, trialReminderDays(settings.trialDays));
  for (const row of await membershipsRepo.dueForReminder(db, atIso, addDays(atIso, REMINDER_DAYS), trialEnd)) {
    if (!(await membershipsRepo.markReminded(db, row.id, atIso)).rowCount) continue;
    const trial = row.source === 'trial';
    await notify(
      row.user_id, 'membership.reminder',
      trial
        ? `Your ${LEVEL_NAME[row.level]} trial ends on ${dayOf(row.ends_at)}. Choose a plan to keep your savings.`
        : `Your ${LEVEL_NAME[row.level]} membership ends on ${dayOf(row.ends_at)}. Renew to keep it.`,
      trial ? 'trial_reminder' : 'membership_reminder',
      { level: LEVEL_NAME[row.level], ends_on: dayOf(row.ends_at), plan_summary: summary }, atIso,
    );
  }
  for (const row of await membershipsRepo.dueForExpiry(db, atIso)) {
    if (!(await membershipsRepo.markExpired(db, row.id, atIso)).rowCount) continue;
    // Another period may carry on: then nothing has ended for the customer.
    if (await membershipsRepo.activeFor(db, row.user_id, atIso)) continue;
    const trial = row.source === 'trial';
    await notify(
      row.user_id, 'membership.expired',
      `Your ${LEVEL_NAME[row.level]} ${trial ? 'trial' : 'membership'} has ended. You are back on the Normal level.`,
      trial ? 'trial_ended' : 'membership_ended',
      { level: LEVEL_NAME[row.level], ends_on: dayOf(row.ends_at), plan_summary: summary }, atIso,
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

/** What the admin membership page shows: who the members are and what they bring in. */
async function getOverview(atIso = now()) {
  const since = addDays(atIso, -30);
  const [byLevel, activeTrials, trialsStarted, trialBuyers, paid, trials] = await Promise.all([
    membershipsRepo.countMembersByLevel(db, atIso),
    membershipsRepo.countActiveTrials(db, atIso),
    membershipsRepo.countTrialsStarted(db, since),
    membershipsRepo.countTrialBuyers(db),
    membershipsRepo.paidSince(db, since),
    membershipsRepo.recentTrials(db),
  ]);
  const count = (level) => byLevel.find((row) => row.level === level)?.c || 0;
  const last30Days = {};
  for (const kind of ['membership', 'detail', 'deepInsights', 'consultation']) {
    const row = paid.find((entry) => entry.kind === kind);
    last30Days[kind] = { orders: row?.orders || 0, cents: row?.cents || 0 };
  }
  return {
    members: { advanced: count('advanced'), vip: count('vip') },
    activeTrials: activeTrials.c, trialsStarted30Days: trialsStarted.c, trialBuyers: trialBuyers.c, last30Days,
    recentTrials: trials.map((row) => ({
      id: row.id, name: row.name, email: row.email, startsAt: row.starts_at, endsAt: row.ends_at,
      running: row.starts_at <= atIso && row.ends_at > atIso, bought: row.bought,
    })),
  };
}

/** What this admin may see: without amounts unless they handle orders. */
async function getOverviewFor(admin) {
  const overview = await getOverview();
  if (seesRevenue(admin)) return overview;
  const last30Days = Object.fromEntries(
    Object.entries(overview.last30Days).map(([kind, { orders }]) => [kind, { orders }]),
  );
  return { ...overview, last30Days };
}

module.exports = {
  getOverview, getOverviewFor, getStatus, grantByAdmin, grantPurchase, levelOf, maintain, maintainQuietly, standingOf, startTrial,
};

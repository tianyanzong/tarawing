'use strict';
const { db, now } = require('../db');
const { dueLimits } = require('../domain/reportDue');
const { isSlowNotable } = require('../domain/requestHealth');
const { seesRevenue } = require('../domain/revenue');
const auditLogsRepo = require('../repositories/auditLogs');
const consultationsRepo = require('../repositories/consultations');
const membershipsRepo = require('../repositories/memberships');
const settingsRepo = require('../repositories/settings');
const ordersRepo = require('../repositories/orders');
const readingsRepo = require('../repositories/readings');
const usersRepo = require('../repositories/users');
const { totalOfLastDay } = require('./requestStatsService');
const { getStripeAdminView } = require('./stripeSettingsService');

const HOUR_MS = 3600 * 1000;
const OVERDUE_HOURS = 48; // an open consultation older than this is overdue
const TREND_DAYS = 30;
const PERIODS = [['last24Hours', 24, 'day'], ['last7Days', 24 * 7, 'week'], ['last30Days', 24 * 30, 'month']];
const AT_ONCE = 3; // of the pool's ten connections, so visitors never wait for the overview

/** Runs the questions a few at a time and gives the answers by name. */
async function askInTurn(questions) {
  const waiting = Object.entries(questions);
  const answers = {};
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) answers[next[0]] = await next[1]();
  }));
  return answers;
}

/** One point per UTC day for the last 30 days, oldest first; days with nothing count as zero. */
function trendOf(first, { usersByDay, readingsByDay, ordersByDay }) {
  const byDay = (rows) => new Map(rows.map((row) => [row.day, row]));
  const [u, r, o] = [byDay(usersByDay), byDay(readingsByDay), byDay(ordersByDay)];
  return Array.from({ length: TREND_DAYS }, (_, i) => {
    const day = new Date(first.getTime() + i * 24 * HOUR_MS).toISOString().slice(0, 10);
    return {
      day, users: u.get(day)?.c || 0, readings: r.get(day)?.c || 0,
      paidOrders: o.get(day)?.c || 0, revenueCents: o.get(day)?.s || 0,
    };
  });
}

/** Whether each thing that must be set before taking money is set; never the values themselves. */
async function getSetup() {
  const [site, features, stripe] = await Promise.all([
    settingsRepo.getSiteValue(db), settingsRepo.getFeatures(db), getStripeAdminView(db),
  ]);
  const smtp = site.smtp || {};
  const endpoints = Array.isArray(site.aiMechanism?.endpoints) ? site.aiMechanism.endpoints : [];
  return {
    paymentMethods: (Array.isArray(site.paymentMethods) ? site.paymentMethods : []).filter((m) => m?.enabled).length,
    email: Boolean(smtp.enabled && smtp.host && smtp.fromEmail && smtp.publicSiteUrl),
    aiProviders: endpoints.filter((e) => e?.enabled && e.apiKeyEncrypted).length,
    stripe: { ready: stripe.ready, mode: stripe.mode },
    consultationsOpen: features.consultationsEnabled === true,
  };
}

async function computeStats(atIso) {
  const at = new Date(atIso);
  const ago = (hours) => new Date(at.getTime() - hours * HOUR_MS).toISOString();
  const since = PERIODS.map(([, hours]) => ago(hours));
  const firstDay = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate() - (TREND_DAYS - 1)));
  const trendFrom = firstDay.toISOString();
  const found = await askInTurn({
    users: () => usersRepo.countOverPeriods(db, since),
    readings: () => readingsRepo.countOverPeriods(db, since),
    orders: () => ordersRepo.paidOverPeriods(db, since),
    waiting: () => ordersRepo.countWaiting(db, dueLimits(atIso)),
    consults: () => consultationsRepo.countOpen(db, ago(OVERDUE_HOURS)),
    levels: () => membershipsRepo.countMembersByLevel(db, atIso),
    trials: () => membershipsRepo.countActiveTrials(db, atIso),
    requests: () => totalOfLastDay(atIso),
    failures: () => auditLogsRepo.countFailuresSince(db, ago(7 * 24)),
    usersByDay: () => usersRepo.countByDaySince(db, trendFrom),
    readingsByDay: () => readingsRepo.countByDaySince(db, trendFrom),
    ordersByDay: () => ordersRepo.paidByDaySince(db, trendFrom),
    readingsByType: () => readingsRepo.countByType(db),
  });
  const { users, readings, orders, consults, failures, requests } = found;
  const { reports_overdue: reportsOverdue, reports_due_soon: reportsDueSoon, ...waiting } = found.waiting;
  const members = (level) => found.levels.find((row) => row.level === level)?.c || 0;
  return {
    totalUsers: users.total,
    totalReadings: readings.total,
    paidOrders: orders.total,
    revenueCents: orders.total_cents,
    waiting: { ...waiting, consultationsToAnswer: consults.c, oldestConsultationAt: consults.oldest },
    periods: Object.fromEntries(PERIODS.map(([key, , period]) => [key, {
      users: users[period], readings: readings[period], paidOrders: orders[period], revenueCents: orders[`${period}_cents`],
    }])),
    members: { advanced: members('advanced'), vip: members('vip'), activeTrials: found.trials.c },
    alerts: {
      aiFailures: failures.ai, emailFailures: failures.email, paymentProblems: failures.payment,
      consultationsOverdue: consults.overdue, overdueHours: OVERDUE_HOURS,
      reportsOverdue, reportsDueSoon,
      requests: requests.requests, serverErrors: requests.errors,
      slowRequests: requests.slow, slowNotable: isSlowNotable(requests),
    },
    trend: trendOf(firstDay, found),
    readingsByType: found.readingsByType,
  };
}

// Admins who open the overview together share one calculation. The result is not
// kept any longer: somebody who just verified an order must see the number change.
let underway = null;
function getStats(atIso = now()) {
  underway ||= computeStats(atIso).finally(() => { underway = null; });
  return underway;
}

const withoutCents = ({ revenueCents: _cents, ...rest }) => rest;

/** What this admin may see. */
async function getStatsFor(admin) {
  const stats = await getStats();
  if (seesRevenue(admin)) return stats;
  return {
    ...withoutCents(stats),
    periods: Object.fromEntries(Object.entries(stats.periods).map(([key, period]) => [key, withoutCents(period)])),
    trend: stats.trend.map(withoutCents),
  };
}

const listAuditLogs = () => auditLogsRepo.listRecent(db);

async function getMonitor(filters) {
  const items = await auditLogsRepo.search(db, filters);
  const eventTypes = await auditLogsRepo.listEventTypes(db);
  return { items, eventTypes: eventTypes.map((row) => row.action) };
}

module.exports = { getMonitor, getSetup, getStats, getStatsFor, listAuditLogs };

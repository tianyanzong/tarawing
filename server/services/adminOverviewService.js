'use strict';
const { db, now } = require('../db');
const auditLogsRepo = require('../repositories/auditLogs');
const consultationsRepo = require('../repositories/consultations');
const membershipsRepo = require('../repositories/memberships');
const settingsRepo = require('../repositories/settings');
const ordersRepo = require('../repositories/orders');
const readingsRepo = require('../repositories/readings');
const usersRepo = require('../repositories/users');
const { getStripeAdminView } = require('./stripeSettingsService');

const HOUR_MS = 3600 * 1000;
const OVERDUE_HOURS = 48; // an open consultation older than this is overdue
const TREND_DAYS = 30;
const PERIODS = [['last24Hours', 24], ['last7Days', 24 * 7], ['last30Days', 24 * 30]];

/** New accounts, readings and paid orders in each window, counted from the same moment. */
async function getPeriods(atIso) {
  const result = {};
  for (const [key, hours] of PERIODS) {
    const since = new Date(new Date(atIso).getTime() - hours * HOUR_MS).toISOString();
    const [users, readings, orders] = await Promise.all([
      usersRepo.countSince(db, since), readingsRepo.countSince(db, since), ordersRepo.paidSince(db, since),
    ]);
    result[key] = { users: users.c, readings: readings.c, paidOrders: orders.c, revenueCents: orders.s };
  }
  return result;
}

/** Things that went wrong in the last 7 days, and consultations that have waited too long. */
async function getAlerts(atIso) {
  const at = new Date(atIso).getTime();
  const [failures, overdue] = await Promise.all([
    auditLogsRepo.countFailuresSince(db, new Date(at - 7 * 24 * HOUR_MS).toISOString()),
    consultationsRepo.countOpenBefore(db, new Date(at - OVERDUE_HOURS * HOUR_MS).toISOString()),
  ]);
  return { aiFailures: failures.ai, emailFailures: failures.email, paymentProblems: failures.payment, consultationsOverdue: overdue.c, overdueHours: OVERDUE_HOURS };
}

/** One point per UTC day for the last 30 days, oldest first; days with nothing count as zero. */
async function getTrend(atIso) {
  const end = new Date(atIso);
  const first = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate() - (TREND_DAYS - 1)));
  const since = first.toISOString();
  const [users, readings, orders] = await Promise.all([
    usersRepo.countByDaySince(db, since), readingsRepo.countByDaySince(db, since), ordersRepo.paidByDaySince(db, since),
  ]);
  const byDay = (rows) => new Map(rows.map((row) => [row.day, row]));
  const [u, r, o] = [byDay(users), byDay(readings), byDay(orders)];
  return Array.from({ length: TREND_DAYS }, (_, i) => {
    const day = new Date(first.getTime() + i * 24 * HOUR_MS).toISOString().slice(0, 10);
    return {
      day, users: u.get(day)?.c || 0, readings: r.get(day)?.c || 0,
      paidOrders: o.get(day)?.c || 0, revenueCents: o.get(day)?.s || 0,
    };
  });
}

async function getMembers(atIso) {
  const [byLevel, trials] = await Promise.all([
    membershipsRepo.countMembersByLevel(db, atIso), membershipsRepo.countActiveTrials(db, atIso),
  ]);
  const count = (level) => byLevel.find((row) => row.level === level)?.c || 0;
  return { advanced: count('advanced'), vip: count('vip'), activeTrials: trials.c };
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

async function getStats(atIso = now()) {
  const [users, readings, paidOrders, revenue, waiting, periods, members, consults, alerts, trend] = await Promise.all([
    usersRepo.countAll(db),
    readingsRepo.countAll(db),
    ordersRepo.countPaid(db),
    ordersRepo.sumPaidCents(db),
    ordersRepo.countWaiting(db),
    getPeriods(atIso),
    getMembers(atIso),
    consultationsRepo.countOpen(db),
    getAlerts(atIso),
    getTrend(atIso),
  ]);
  const readingsByType = await readingsRepo.countByType(db);
  return {
    totalUsers: users.c,
    totalReadings: readings.c,
    paidOrders: paidOrders.c,
    revenueCents: revenue.s,
    waiting: { ...waiting, consultationsToAnswer: consults.c, oldestConsultationAt: consults.oldest },
    periods,
    members,
    alerts,
    trend,
    readingsByType,
  };
}

const listAuditLogs = () => auditLogsRepo.listRecent(db);

async function getMonitor(filters) {
  const items = await auditLogsRepo.search(db, filters);
  const eventTypes = await auditLogsRepo.listEventTypes(db);
  return { items, eventTypes: eventTypes.map((row) => row.action) };
}

module.exports = { getMonitor, getSetup, getStats, listAuditLogs };

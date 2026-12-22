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
  const [users, readings, paidOrders, revenue, waiting, periods, members, consults] = await Promise.all([
    usersRepo.countAll(db),
    readingsRepo.countAll(db),
    ordersRepo.countPaid(db),
    ordersRepo.sumPaidCents(db),
    ordersRepo.countWaiting(db),
    getPeriods(atIso),
    getMembers(atIso),
    consultationsRepo.countOpen(db),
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

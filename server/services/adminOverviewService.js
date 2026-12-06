'use strict';
const { db } = require('../db');
const auditLogsRepo = require('../repositories/auditLogs');
const ordersRepo = require('../repositories/orders');
const readingsRepo = require('../repositories/readings');
const usersRepo = require('../repositories/users');

async function getStats() {
  const [users, readings, paidOrders, revenue, waiting] = await Promise.all([
    usersRepo.countAll(db),
    readingsRepo.countAll(db),
    ordersRepo.countPaid(db),
    ordersRepo.sumPaidCents(db),
    ordersRepo.countWaiting(db),
  ]);
  const readingsByType = await readingsRepo.countByType(db);
  return {
    totalUsers: users.c,
    totalReadings: readings.c,
    paidOrders: paidOrders.c,
    revenueCents: revenue.s,
    waiting,
    readingsByType,
  };
}

const listAuditLogs = () => auditLogsRepo.listRecent(db);

async function getMonitor(filters) {
  const items = await auditLogsRepo.search(db, filters);
  const eventTypes = await auditLogsRepo.listEventTypes(db);
  return { items, eventTypes: eventTypes.map((row) => row.action) };
}

module.exports = { getMonitor, getStats, listAuditLogs };

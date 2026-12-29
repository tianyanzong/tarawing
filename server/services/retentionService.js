'use strict';
// How long data nobody needs any more is kept.
const { db } = require('../db');
const adminMessagesRepo = require('../repositories/adminMessages');
const aiCallsRepo = require('../repositories/aiCalls');
const auditLogsRepo = require('../repositories/auditLogs');
const jobsRepo = require('../repositories/jobs');
const notificationsRepo = require('../repositories/notifications');
const promosRepo = require('../repositories/promos');
const refundRequestsRepo = require('../repositories/refundRequests');
const requestStatsRepo = require('../repositories/requestStats');
const readingsRepo = require('../repositories/readings');
const stripeEventsRepo = require('../repositories/stripeEvents');
const userSessionsRepo = require('../repositories/userSessions');
const { deleteExpiredBefore } = require('./authTokenService');
const { logger } = require('../utils/logger');
const { SESSION_DAYS } = require('../utils/signInTokens');

const ANONYMOUS_READING_DAYS = 90;
const ENDED_JOB_DAYS = 7;
const RECORD_DAYS = {
  emailLinks: 7, // after they stopped working
  readNotifications: 180,
  notifications: 365,
  adminMessages: 180, // while the read ones are here, so that the count of readers is right
  stripeEvents: 90, // Stripe repeats an event for a few days at most
  aiCalls: 365,
  requestStats: 30,
  auditLogs: 730, // records about money are kept
  refundRequests: 730, // after they were decided or withdrawn
  promoCodes: 730, // after they ended; one that a payment names is kept
};

const daysAgo = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

/** Removes readings no account claimed in time. */
async function purgeAnonymousReadings(database = db) {
  const { rowCount } = await readingsRepo.deleteAnonymousBefore(database, daysAgo(ANONYMOUS_READING_DAYS));
  if (rowCount) logger.info('Removed unclaimed readings', { count: rowCount });
  return rowCount;
}

/** Removes the records of queued work that ended a while ago. */
async function purgeEndedJobs(database = db) {
  await jobsRepo.deleteEndedBefore(database, daysAgo(ENDED_JOB_DAYS));
}

/** Removes old email links, sign-ins that ran out, notifications, the list of messages admins wrote, Stripe event numbers, AI call records, request counts, audit entries, old discount codes and ended refund requests. */
async function purgeRecords(database = db) {
  await deleteExpiredBefore(database, daysAgo(RECORD_DAYS.emailLinks));
  await userSessionsRepo.deleteBefore(database, daysAgo(SESSION_DAYS));
  await notificationsRepo.deleteBefore(database, { read: daysAgo(RECORD_DAYS.readNotifications), any: daysAgo(RECORD_DAYS.notifications) });
  await adminMessagesRepo.deleteBefore(database, daysAgo(RECORD_DAYS.adminMessages));
  await stripeEventsRepo.deleteBefore(database, daysAgo(RECORD_DAYS.stripeEvents));
  await aiCallsRepo.deleteBefore(database, daysAgo(RECORD_DAYS.aiCalls));
  await requestStatsRepo.deleteBefore(database, daysAgo(RECORD_DAYS.requestStats).slice(0, 13));
  await auditLogsRepo.deleteBefore(database, daysAgo(RECORD_DAYS.auditLogs));
  await promosRepo.deleteEndedBefore(database, daysAgo(RECORD_DAYS.promoCodes));
  await refundRequestsRepo.deleteEndedBefore(database, daysAgo(RECORD_DAYS.refundRequests));
}

/** Failing is logged, never thrown. */
async function purgeQuietly() {
  try {
    await purgeAnonymousReadings();
    await purgeEndedJobs();
    await purgeRecords();
  } catch (err) {
    logger.error('Could not remove old readings and records', { err });
  }
}

module.exports = { purgeAnonymousReadings, purgeQuietly, purgeRecords };

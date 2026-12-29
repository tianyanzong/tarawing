/**
 * server/server.js — Tarawing API. Express + PostgreSQL.
 * Mirrors the route-and-permission architecture of the reference project
 * (tianyan) — JWT user auth, admin RBAC over permission domains, a JSONB
 * "readings" table standing in for its per-tool report subtables, and an
 * admin-verified order/payment state machine — adapted to an
 * astrology/tarot domain and written in English throughout.
 *
 * Layers: routes/ (HTTP) -> services/ (business rules) -> repositories/ (SQL).
 * This file only guards the environment, prepares the database and listens.
 */
'use strict';
require('dotenv').config({ quiet: true });

const { environmentProblems, environmentWarnings } = require('./utils/environment');
const { logger } = require('./utils/logger');
const {
  initSchema, ensureSuperAdmin, seedDemoData, seedFaq, seedArticles,
  seedSettings, normalizeBrandText, updateLegacyFaq,
  closeDb, withoutTimeLimit,
} = require('./db');
const { createApp } = require('./app');
const { createShutdown } = require('./utils/shutdown');
const { maintainQuietly } = require('./services/visitService');
const { purgeExpired } = require('./services/rateLimitService');
const { warmCharts } = require('./services/astrologyService');
const { warmPlaces } = require('./services/placeService');
const { purgeQuietly } = require('./services/retentionService');
const { closeWorkers } = require('./services/computeService');
const { closePasswordWorkers } = require('./utils/passwords');
const { createRunner } = require('./services/jobRunner');
const { handlers, lanes } = require('./services/jobHandlers');
const { maintainQuietly: maintainMembershipsQuietly } = require('./services/membershipService');
const { giveDueRewardsQuietly } = require('./services/referralService');
const { tellQuietly: tellOfEndingCouponsQuietly } = require('./services/couponExpiryService');
const { remindQuietly } = require('./services/reportDeadlineService');
const { tellQuietly: tellOfLateReportsQuietly } = require('./services/reportDelayService');
const requestStats = require('./services/requestStatsService');

// ── Startup guard ────────────────────────────────────────────────
const problems = environmentProblems(process.env);
if (problems.length) {
  for (const problem of problems) logger.error(problem);
  process.exit(1);
}
for (const warning of environmentWarnings(process.env)) logger.warn(warning);

const app = createApp();

// ══════════════════════════ BOOT ══════════════════════════
// Under the ten seconds Docker waits before it kills.
const STOP_WITHIN_MS = 8000;
const PORT = process.env.PORT || 3301;
(async () => {
  await withoutTimeLimit(initSchema);
  await ensureSuperAdmin();
  await seedSettings();
  await seedFaq();
  await seedArticles();
  if (process.env.SEED_DEMO_DATA === 'true') await seedDemoData();
  await normalizeBrandText();
  await updateLegacyFaq();
  // Visitor totals are folded and old raw rows dropped at start and every six hours.
  await maintainQuietly();
  setInterval(maintainQuietly, 6 * 60 * 60 * 1000).unref();
  // Rate limit counters whose window has run out are removed every hour.
  await purgeExpired();
  setInterval(purgeExpired, 60 * 60 * 1000).unref();
  // Readings no account claimed are removed at start and every six hours.
  await purgeQuietly();
  setInterval(purgeQuietly, 6 * 60 * 60 * 1000).unref();
  // Memberships that end soon or have ended are noticed at start and every six hours.
  await maintainMembershipsQuietly();
  setInterval(maintainMembershipsQuietly, 6 * 60 * 60 * 1000).unref();
  // Paid reports and follow-up answers in the last of their three days are looked for at start and every hour.
  await remindQuietly();
  setInterval(remindQuietly, 60 * 60 * 1000).unref();
  // Customers whose report or answer is late are told so in the app, at start and every hour.
  await tellOfLateReportsQuietly();
  setInterval(tellOfLateReportsQuietly, 60 * 60 * 1000).unref();
  // Request counts are written every minute, and looked at for errors and slowness.
  setInterval(requestStats.keepQuietly, 60 * 1000).unref();
  // Friends whose payment has passed its seven days are looked for at start and every hour: whoever invited them gets a coupon.
  await giveDueRewardsQuietly();
  setInterval(giveDueRewardsQuietly, 60 * 60 * 1000).unref();

  await tellOfEndingCouponsQuietly();
  setInterval(tellOfEndingCouponsQuietly, 60 * 60 * 1000).unref();
  warmCharts();
  // Emails and AI drafts, with whatever the last process left unfinished.
  const runner = createRunner({ lanes, handlers });
  const server = app.listen(PORT, (err) => {
    // Express hands a failure to listen (the port is taken) to this callback.
    if (err) {
      logger.error('Could not listen', { err });
      process.exit(1);
    }
    logger.info(`Tarawing API listening on :${PORT}`);
    warmPlaces();
    runner.start();
  });
  const shutdown = createShutdown({ server, steps: [requestStats.flush, runner.stop, closeWorkers, closePasswordWorkers, closeDb], timeoutMs: STOP_WITHIN_MS });
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
})().catch((err) => {
  if (err.code === '3D000') {
    logger.error(`Database does not exist yet. Create it first, e.g.: createdb ${process.env.PGDATABASE || '<your DB name from DATABASE_URL>'}`);
  } else if (err.code === 'ECONNREFUSED') {
    logger.error('Could not reach PostgreSQL — is it running? Check DATABASE_URL in server/.env.');
  } else if (err.code === '28P01' || err.code === '28000') {
    logger.error('PostgreSQL rejected the username/password in DATABASE_URL — check server/.env.');
  } else {
    logger.error('Fatal startup error', { err });
  }
  process.exit(1);
});

module.exports = app;

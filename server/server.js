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
require('dotenv').config();

const { logger } = require('./utils/logger');
const {
  initSchema, ensureSuperAdmin, seedDemoData, seedFaq, seedArticles,
  seedSettings, normalizeBrandText, updateLegacyFaq,
} = require('./db');
const { createApp } = require('./app');
const { maintainQuietly } = require('./services/visitService');
const { purgeExpired } = require('./services/rateLimitService');
const { purgeQuietly } = require('./services/retentionService');
const { maintainQuietly: maintainMembershipsQuietly } = require('./services/membershipService');

// ── Production startup guard ─────────────────────────────────────
if (process.env.NODE_ENV === 'production') {
  const placeholderJwt = !process.env.JWT_SECRET || process.env.JWT_SECRET.includes('CHANGE');
  const placeholderAdmin = !process.env.ADMIN_TOKEN || process.env.ADMIN_TOKEN.includes('CHANGE');
  if (placeholderJwt) { logger.error('Production requires a real JWT_SECRET'); process.exit(1); }
  if (placeholderAdmin) { logger.error('Production requires a real ADMIN_TOKEN'); process.exit(1); }
  if (process.env.DB_REINIT === 'true') { logger.error('DB_REINIT=true is not allowed in production'); process.exit(1); }
}

const app = createApp();

// ══════════════════════════ BOOT ══════════════════════════
const PORT = process.env.PORT || 3301;
(async () => {
  await initSchema();
  await ensureSuperAdmin();
  await seedSettings();
  await seedFaq();
  await seedArticles();
  if (process.env.NODE_ENV !== 'production') await seedDemoData();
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
  app.listen(PORT, () => logger.info(`Tarawing API listening on :${PORT}`));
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

'use strict';
// Creates and upgrades the tables. It runs at every start, so each statement can
// be repeated and leaves existing rows valid.
const { logger } = require('../../utils/logger');
const { db } = require('../pool');
const { createAccounts } = require('./accounts');
const { createContent } = require('./content');
const { createMessages } = require('./messages');
const { createOperations } = require('./operations');
const { createPayments } = require('./payments');
const { createPromotions } = require('./promotions');
const { createReadings } = require('./readings');

async function dropAll(database = db) {
  logger.warn('DB_REINIT=true — dropping all tables in 3s (Ctrl+C to cancel)');
  await new Promise((r) => setTimeout(r, 3000));
  await database.run(`DROP TABLE IF EXISTS
    jobs, stripe_customers, page_views, visit_daily, visit_daily_pages, rate_limit_buckets,
    audit_logs, faq, articles, notifications, admin_messages, consultations, refund_requests, referrals, orders, promo_codes, memberships, stripe_events, payment_images,
    readings, auth_tokens, user_sessions, admins, settings, schema_migrations, users CASCADE`);
  logger.warn('All tables dropped');
}

async function initSchema(database = db) {
  if (process.env.DB_REINIT === 'true') {
    if (process.env.NODE_ENV === 'production') {
      logger.error('DB_REINIT=true is not allowed in production'); process.exit(1);
    }
    await dropAll(database);
  }

  await database.run(`CREATE TABLE IF NOT EXISTS schema_migrations (
    key         TEXT PRIMARY KEY,
    applied_at  TEXT NOT NULL
  )`);

  // In this order: later tables refer to earlier ones, and payments read the settings.
  await createAccounts(database);
  await createContent(database);
  await createReadings(database);
  await createPayments(database);
  await createPromotions(database);
  await createMessages(database);
  await createOperations(database);

  logger.info('DB schema v1 ready');
}

module.exports = { dropAll, initSchema };

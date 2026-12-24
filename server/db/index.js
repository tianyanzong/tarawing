/**
 * server/db/index.js — the database as the rest of the server sees it.
 *
 * pool.js holds the connection, schema/ the tables and their upgrades, seed/ the
 * first rows. A single `readings` table (JSONB input and result) holds every
 * reading type, because they all share one shape: input, basic result, reports.
 */
'use strict';
const { closeDb, db, id, now, withoutTimeLimit } = require('./pool');
const { dropAll, initSchema } = require('./schema');
const { ensureSuperAdmin } = require('./seed/admin');
const { normalizeBrandText, seedArticles, seedFaq, updateLegacyFaq } = require('./seed/content');
const { seedDemoData } = require('./seed/demo');
const { seedSettings } = require('./seed/settings');

module.exports = {
  updateLegacyFaq, db, closeDb, dropAll, initSchema, ensureSuperAdmin, seedDemoData, seedFaq,
  seedArticles, seedSettings, normalizeBrandText, id, now, withoutTimeLimit,
};

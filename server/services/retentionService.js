'use strict';
// How long data nobody owns is kept.
const { db } = require('../db');
const readingsRepo = require('../repositories/readings');
const { logger } = require('../utils/logger');

const ANONYMOUS_READING_DAYS = 90;

/** Removes readings no account claimed in time. */
async function purgeAnonymousReadings(database = db) {
  const cutoff = new Date(Date.now() - ANONYMOUS_READING_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { rowCount } = await readingsRepo.deleteAnonymousBefore(database, cutoff);
  if (rowCount) logger.info('Removed unclaimed readings', { count: rowCount });
  return rowCount;
}

/** Failing is logged, never thrown. */
async function purgeQuietly() {
  try {
    await purgeAnonymousReadings();
  } catch (err) {
    logger.error('Could not remove unclaimed readings', { err });
  }
}

module.exports = { ANONYMOUS_READING_DAYS, purgeAnonymousReadings, purgeQuietly };

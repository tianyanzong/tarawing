'use strict';
// How long data nobody owns is kept.
const { db } = require('../db');
const jobsRepo = require('../repositories/jobs');
const readingsRepo = require('../repositories/readings');
const { logger } = require('../utils/logger');

const ANONYMOUS_READING_DAYS = 90;
const ENDED_JOB_DAYS = 7;

/** Removes readings no account claimed in time. */
async function purgeAnonymousReadings(database = db) {
  const cutoff = new Date(Date.now() - ANONYMOUS_READING_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { rowCount } = await readingsRepo.deleteAnonymousBefore(database, cutoff);
  if (rowCount) logger.info('Removed unclaimed readings', { count: rowCount });
  return rowCount;
}

/** Removes the records of queued work that ended a while ago. */
async function purgeEndedJobs(database = db) {
  await jobsRepo.deleteEndedBefore(database, new Date(Date.now() - ENDED_JOB_DAYS * 24 * 60 * 60 * 1000).toISOString());
}

/** Failing is logged, never thrown. */
async function purgeQuietly() {
  try {
    await purgeAnonymousReadings();
    await purgeEndedJobs();
  } catch (err) {
    logger.error('Could not remove old readings and jobs', { err });
  }
}

module.exports = { ANONYMOUS_READING_DAYS, purgeAnonymousReadings, purgeEndedJobs, purgeQuietly };

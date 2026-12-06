'use strict';
// Limits attempts per key. The counts live in PostgreSQL, so a restart does not
// give a password guesser a fresh start, and every process counts the same ones.
const { db } = require('../db');
const rateLimitsRepo = require('../repositories/rateLimits');
const { logger } = require('../utils/logger');

/**
 * True while `key` has made at most `max` attempts in the window. If the counters
 * cannot be read the attempt is allowed: sign-in must keep working, and the
 * failure is logged for an admin to see.
 */
async function allow(key, max, windowMs, database = db) {
  try {
    const row = await rateLimitsRepo.hit(database, key, windowMs, Date.now());
    const count = Number(row?.count);
    if (!Number.isFinite(count)) throw new Error('The rate limit counter returned no count.');
    return count <= max;
  } catch (err) {
    logger.error('Rate limit counters unavailable; allowing the request', { err, key: key.split(':')[0] });
    return true;
  }
}

/** Removes counters whose window has run out. Failing is logged, never thrown. */
async function purgeExpired(database = db) {
  try {
    await rateLimitsRepo.purgeExpired(database, Date.now());
  } catch (err) {
    logger.error('Could not purge expired rate limit counters', { err });
  }
}

module.exports = { allow, purgeExpired };

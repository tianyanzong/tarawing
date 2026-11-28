'use strict';
const { db } = require('../db');
const healthRepo = require('../repositories/health');
const { HttpError } = require('../utils/http');
const { logger } = require('../utils/logger');

/** Used by deployment to decide whether a new release can serve requests. */
async function checkHealth(database = db) {
  try {
    await healthRepo.ping(database);
  } catch (err) {
    logger.error('Health check failed', { err });
    throw new HttpError(503, 'Database unavailable.');
  }
  return { status: 'ok' };
}

module.exports = { checkHealth };

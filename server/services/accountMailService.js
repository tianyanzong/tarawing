'use strict';
const { db } = require('../db');
const { logger } = require('../utils/logger');
const { queueAccountEmail } = require('./mailJobs');

/** Resolves false when the site does not send email, or the email could not be stored. */
async function sendUserVerificationEmail(user, database = db) {
  try {
    return await queueAccountEmail(database, 'verification', user);
  } catch (err) {
    logger.error('Verification email could not be queued', { err, userId: user.id });
    return false;
  }
}

/** Stored after the response, so response timing does not reveal whether an account exists. */
function queueAfterResponse(type, user, options) {
  setImmediate(() => {
    queueAccountEmail(db, type, user, options)
      .catch((err) => logger.error('Account email could not be queued', { err, type, userId: user.id }));
  });
}

module.exports = { queueAfterResponse, sendUserVerificationEmail };

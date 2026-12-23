'use strict';
// What is free for a new account waits for a confirmed email address, so that made-up
// addresses cannot collect it again and again. While the site cannot send email nobody
// could confirm one, so nobody is asked to.
const { HttpError } = require('../utils/http');
const { canSend } = require('./mailService');
const { getSiteSettings } = require('./settingsService');

async function needsVerifiedEmail(user, database) {
  if (!user || user.email_verified_at) return false;
  return canSend((await getSiteSettings(database)).smtp);
}

const emailNotVerified = (message) => new HttpError(403, message, { code: 'EMAIL_NOT_VERIFIED' });

module.exports = { emailNotVerified, needsVerifiedEmail };

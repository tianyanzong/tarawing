'use strict';
// What is free for a new account waits for a confirmed email address, so that made-up
// addresses cannot collect it again and again. While the site cannot send email nobody
// could confirm one, so nobody is asked to.
const { HttpError } = require('../utils/http');
const { canSend } = require('./mailService');
const { getSiteSettings } = require('./settingsService');

const isUnconfirmed = (user) => Boolean(user) && !user.email_verified_at;

/** For whoever already has the site settings. */
const needsVerifiedEmailIn = (site, user) => isUnconfirmed(user) && canSend(site.smtp);

async function needsVerifiedEmail(user, database) {
  return isUnconfirmed(user) && canSend((await getSiteSettings(database)).smtp);
}

const emailNotVerified = (message) => new HttpError(403, message, { code: 'EMAIL_NOT_VERIFIED' });

module.exports = { emailNotVerified, needsVerifiedEmail, needsVerifiedEmailIn };

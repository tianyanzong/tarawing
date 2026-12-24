'use strict';
// What AI drafts may cost: a daily limit on those that start by themselves, and a
// record of every call. A draft over the limit is left to a person, so nothing a
// customer has ordered is lost.
const { db, id, now } = require('../db');
const aiCallsRepo = require('../repositories/aiCalls');
const rateLimitsRepo = require('../repositories/rateLimits');
const { FinalJobError } = require('./jobRunner');

const DAY_MS = 24 * 60 * 60 * 1000;
// Each attempt counts, and one attempt may ask several providers.
const ACCOUNT_DAILY_DRAFTS = 20;
const SITE_DAILY_DRAFTS = 200;

async function count(key, limit, message) {
  const { count: used } = await rateLimitsRepo.hit(db, key, DAY_MS, Date.now());
  if (used > limit) throw new FinalJobError(message);
}

/** Counts one automatic attempt, or refuses it for good. The account goes first, so that one over its limit uses nothing of the site's. */
async function countAutomaticDraft(userId) {
  if (userId) await count(`ai:account:${userId}`, ACCOUNT_DAILY_DRAFTS, 'This account reached its daily limit of automatic AI drafts. Write it by hand or ask for a draft.');
  await count('ai:site', SITE_DAILY_DRAFTS, 'The site reached its daily limit of automatic AI drafts. Write it by hand or ask for a draft.');
}

const recordCall = (call) => aiCallsRepo.insert(db, { id: id('aic'), at: now(), ...call });

module.exports = { ACCOUNT_DAILY_DRAFTS, SITE_DAILY_DRAFTS, countAutomaticDraft, recordCall };

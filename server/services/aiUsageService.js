'use strict';
// What AI drafts may cost: a daily limit on those that start by themselves, and a
// record of every call. A draft over the limit is left to a person, so nothing a
// customer has ordered is lost.
const { db, id, now } = require('../db');
const aiCallsRepo = require('../repositories/aiCalls');
const rateLimitsRepo = require('../repositories/rateLimits');
const { dayOf, shiftDay } = require('../domain/visits');
const { FinalJobError } = require('./jobRunner');
const { getSiteSettings } = require('./settingsService');

const DAY_MS = 24 * 60 * 60 * 1000;
// Each attempt counts, and one attempt may ask several providers.
const ACCOUNT_DAILY_DRAFTS = 20;
const SITE_DAILY_DRAFTS = 200;
const SITE_KEY = 'ai:site';
const NOTHING = { used: 0, unusable: 0, failed: 0, input_tokens: 0, output_tokens: 0 };

async function count(key, limit, message) {
  const { count: attempts } = await rateLimitsRepo.hit(db, key, DAY_MS, Date.now());
  if (attempts > limit) throw new FinalJobError(message);
}

/** Counts one automatic attempt, or refuses it for good. The account goes first, so that one over its limit uses nothing of the site's. */
async function countAutomaticDraft(userId) {
  if (userId) await count(`ai:account:${userId}`, ACCOUNT_DAILY_DRAFTS, 'This account reached its daily limit of automatic AI drafts. Write it by hand or ask for a draft.');
  await count(SITE_KEY, SITE_DAILY_DRAFTS, 'The site reached its daily limit of automatic AI drafts. Write it by hand or ask for a draft.');
}

const recordCall = (call) => aiCallsRepo.insert(db, { id: id('aic'), at: now(), ...call });

/**
 * The calls of the last `days` UTC days, today included, by day and by model. A
 * provider that was taken out of the settings has no name any more. What a call
 * cost is not known here: providers count tokens and set their own prices.
 */
async function getSummary(days) {
  const from = shiftDay(dayOf(now()), -(days - 1));
  const [byDay, byModel, siteUsed, { aiMechanism }] = await Promise.all([
    aiCallsRepo.byDaySince(db, from), aiCallsRepo.byModelSince(db, from),
    rateLimitsRepo.used(db, SITE_KEY, Date.now()), getSiteSettings(),
  ]);
  const found = new Map(byDay.map((row) => [row.day, row]));
  const series = Array.from({ length: days }, (_, offset) => {
    const day = shiftDay(from, offset);
    return { day, ...NOTHING, ...found.get(day) };
  });
  const names = new Map((aiMechanism?.endpoints || []).map((endpoint) => [endpoint.id, endpoint.name]));
  return {
    days,
    series,
    totals: Object.fromEntries(Object.keys(NOTHING).map((key) => [key, series.reduce((sum, row) => sum + row[key], 0)])),
    models: byModel.map(({ provider_id: provider, ...row }) => ({ provider: names.get(provider) ?? null, ...row })),
    limits: { site_used: siteUsed, site: SITE_DAILY_DRAFTS, account: ACCOUNT_DAILY_DRAFTS },
  };
}

module.exports = { ACCOUNT_DAILY_DRAFTS, SITE_DAILY_DRAFTS, countAutomaticDraft, getSummary, recordCall };

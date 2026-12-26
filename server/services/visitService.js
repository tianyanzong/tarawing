'use strict';
// Visitor statistics: what is recorded, and how it is summarised for the admin.
const { db, id, now } = require('../db');
const visitsRepo = require('../repositories/visits');
const {
  RAW_DAYS, dayOf, deviceOf, isBot, normalizePath, referrerHost, shiftDay, visitorId,
} = require('../domain/visits');
const { jwtSecret } = require('../utils/environment');
const { logger } = require('../utils/logger');

const RECENT_DAYS = 7;
const RECENT_ROWS = 200;
const TOP = 15;

/** Records one page view. Returns false when it was left out on purpose. */
async function record({ path, referrer, ip, userAgent, host, signedIn }) {
  const clean = normalizePath(path);
  if (!clean || isBot(userAgent)) return false;
  const at = now();
  const day = dayOf(at);
  await visitsRepo.insertView(db, {
    id: id('pv'),
    at,
    day,
    path: clean,
    referrer: referrerHost(referrer, host),
    visitor: visitorId(jwtSecret(), day, ip || 'unknown', userAgent),
    device: deviceOf(userAgent),
    signedIn: !!signedIn,
  });
  return true;
}

// The day this process last did the upkeep on: until the next one, no other day is finished.
let keptUpOn = null;

/** Folds finished days into their totals and drops raw rows older than RAW_DAYS. */
async function maintain() {
  const today = dayOf(now());
  await visitsRepo.rollUpFinishedDays(db, today);
  await visitsRepo.pruneBefore(db, shiftDay(today, -RAW_DAYS));
  keptUpOn = today;
}

/** The same, for the timer: a failure is logged and the next run tries again. */
async function maintainQuietly() {
  try {
    await maintain();
  } catch (err) {
    logger.error('Visitor statistics upkeep failed', { err });
  }
}

const sumBy = (rows, key) => rows.reduce((total, row) => total + (row[key] || 0), 0);

function mergePages(...lists) {
  const merged = new Map();
  for (const list of lists) {
    for (const page of list) {
      const known = merged.get(page.path) || { path: page.path, views: 0, visitors: 0 };
      known.views += page.views;
      known.visitors += page.visitors;
      merged.set(page.path, known);
    }
  }
  return [...merged.values()].sort((a, b) => b.views - a.views || a.path.localeCompare(b.path));
}

/** One row per day of the last `days` days, today included, empty days as zeros. */
async function getSummary(days) {
  const today = dayOf(now());
  // The timer does the upkeep. Only the first look after midnight may come before it.
  if (keptUpOn !== today) await maintain();
  const from = shiftDay(today, -(days - 1));
  const [finished, live, finishedPages, livePages] = await Promise.all([
    visitsRepo.dailyBetween(db, from, today),
    visitsRepo.totalsForDay(db, today),
    visitsRepo.pagesBetween(db, from, today),
    visitsRepo.pagesSince(db, today),
  ]);
  const byDay = new Map(finished.map((row) => [row.day, row]));
  byDay.set(today, { day: today, ...live });

  const series = [];
  for (let offset = 0; offset < days; offset += 1) {
    const day = shiftDay(from, offset);
    const row = byDay.get(day);
    series.push({
      day,
      views: row?.views || 0,
      visitors: row?.visitors || 0,
      signed_in_views: row?.signed_in_views || 0,
    });
  }
  return {
    days,
    rawDays: RAW_DAYS,
    series,
    totals: {
      views: sumBy(series, 'views'),
      // One person on three days is counted three times: visitors are told apart per day.
      visitors: sumBy(series, 'visitors'),
      signed_in_views: sumBy(series, 'signed_in_views'),
    },
    topPages: mergePages(finishedPages, livePages.filter((page) => page.views)).slice(0, TOP),
  };
}

/** The short-term detail: the last RECENT_DAYS days from the raw rows. */
async function getRecent() {
  const from = shiftDay(dayOf(now()), -(RECENT_DAYS - 1));
  const [pages, referrers, devices, rows] = await Promise.all([
    visitsRepo.pagesSince(db, from),
    visitsRepo.referrersSince(db, from),
    visitsRepo.devicesSince(db, from),
    visitsRepo.rowsSince(db, from, RECENT_ROWS),
  ]);
  return {
    days: RECENT_DAYS, rawDays: RAW_DAYS, pages: pages.slice(0, TOP), referrers, devices, rows,
  };
}

module.exports = { getRecent, getSummary, maintain, maintainQuietly, record };

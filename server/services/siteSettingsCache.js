'use strict';
// The site settings hold every email and PDF template, too much to fetch for each
// page that shows a price. Those pages share one reading of them for a moment.
// Whatever charges, decides or sends reads the database (`getSiteSettings`).
const { db } = require('../db');
const settingsRepo = require('../repositories/settings');

// A save in this process shows at once; another process shows it after this long.
const KEEP_MS = 10 * 1000;
let kept = null;

/** To look at, never to change: everybody gets the same object. */
function recentSiteSettings() {
  if (kept && Date.now() < kept.until) return kept.reading;
  const mine = { until: Date.now() + KEEP_MS, reading: settingsRepo.getSiteValue(db) };
  mine.reading.catch(() => { if (kept === mine) kept = null; });
  kept = mine;
  return mine.reading;
}

/** Also drops a reading under way, which may have begun before the save. */
function forgetSiteSettings() {
  kept = null;
}

module.exports = { forgetSiteSettings, recentSiteSettings };

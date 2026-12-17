'use strict';
// The monitor container: `node scripts/watch.js`. See services/watchService.js.
require('dotenv').config({ quiet: true });

const { sendContactEmail } = require('../services/mailService');
const { getSiteSettings } = require('../services/settingsService');
const { createWatcher } = require('../services/watchService');
const { logger } = require('../utils/logger');

const URLS = (process.env.WATCH_URLS || 'http://server:3301/api/health http://client:3300/')
  .split(/\s+/).filter(Boolean);
const INTERVAL_MS = 60 * 1000;

async function probe(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    await res.body?.cancel();
    return res.ok ? null : `answered ${res.status}`;
  } catch (err) {
    return err.cause?.code || err.cause?.message || err.name;
  }
}

const watcher = createWatcher({
  urls: URLS, probe, loadSettings: () => getSiteSettings(), send: sendContactEmail, log: logger,
});

// The next round is booked when this one ends, so a slow one never overlaps.
async function round() {
  try {
    await watcher.tick();
  } catch (err) {
    logger.error('Site check could not run', { err });
  }
  setTimeout(round, INTERVAL_MS);
}

// A stop from Docker ends it at once.
process.on('SIGTERM', () => process.exit(0));
logger.info('Watching the site', { urls: URLS });
round();

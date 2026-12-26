'use strict';
// The site settings hold every email and PDF template, too much to fetch for each
// page that shows a price. Those pages share one reading of them for a moment.
// Whatever charges, decides or sends reads the database (`getSiteSettings`).
const { db } = require('../db');
const settingsRepo = require('../repositories/settings');
const { shortCache } = require('../utils/shortCache');

// A save in this process shows at once; another process shows it after this long.
const site = shortCache(() => settingsRepo.getSiteValue(db), 10 * 1000);

module.exports = { forgetSiteSettings: site.forget, recentSiteSettings: site.recent };

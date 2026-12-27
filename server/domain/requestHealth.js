'use strict';
// What counts as a slow request, and when errors or slowness are worth waking somebody for.

const SLOW_MS = 2000;
/** The stretch of time that is judged, and how long it stays quiet about a trouble it told of. */
const WINDOW_MS = 10 * 60 * 1000;
const QUIET_MS = 6 * 60 * 60 * 1000;
// Both must be reached: one bad request at night is no outage, nor are five among thousands.
const LIMITS = {
  errors: { least: 5, share: 0.05 },
  slow: { least: 10, share: 0.2 },
};
// On the overview slow requests stand out from this share on: a PDF now and then is slow by nature.
const NOTABLE_SLOW_SHARE = 0.01;

/** Adds up rows of `{ requests, errors, slow }`. */
const totalOf = (rows) => rows.reduce((sum, row) => ({
  requests: sum.requests + row.requests, errors: sum.errors + row.errors, slow: sum.slow + row.slow,
}), { requests: 0, errors: 0, slow: 0 });

/** @returns {('errors'|'slow')[]} the troubles these counts show */
const troublesIn = (total) => Object.keys(LIMITS).filter(
  (kind) => total[kind] >= LIMITS[kind].least && total[kind] >= total.requests * LIMITS[kind].share,
);

const isSlowNotable = ({ requests, slow }) => slow > 0 && slow >= requests * NOTABLE_SLOW_SHARE;

module.exports = { QUIET_MS, SLOW_MS, WINDOW_MS, isSlowNotable, totalOf, troublesIn };

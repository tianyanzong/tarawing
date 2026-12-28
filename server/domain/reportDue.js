'use strict';
// The Terms promise a paid Deep Insights report or personal reading within three days of the
// payment being confirmed, and the answer to a follow-up within three days of the question.
// `since` is that moment. The last day of the three is when somebody is told.

const REPORT_DAYS = 3;
const SOON_HOURS = 24;
const HOUR_MS = 3600 * 1000;
const LIMIT_MS = REPORT_DAYS * 24 * HOUR_MS;

const reportDueAt = (since) => new Date(Date.parse(since) + LIMIT_MS).toISOString();

/** What is owed since these moments or earlier is overdue, or due soon. */
const dueLimits = (at) => ({
  overdue: new Date(Date.parse(at) - LIMIT_MS).toISOString(),
  soon: new Date(Date.parse(at) - LIMIT_MS + SOON_HOURS * HOUR_MS).toISOString(),
});

/** @returns {'overdue'|'soon'|'later'} */
function dueStatus(since, at) {
  const start = Date.parse(since);
  const limits = dueLimits(at);
  if (start <= Date.parse(limits.overdue)) return 'overdue';
  return start <= Date.parse(limits.soon) ? 'soon' : 'later';
}

/** Somebody is told once when something is due soon, and once more when it is overdue. */
function needsTelling({ since, toldAt }, at) {
  const status = dueStatus(since, at);
  if (status === 'later') return false;
  return !toldAt || (status === 'overdue' && Date.parse(toldAt) < Date.parse(reportDueAt(since)));
}

module.exports = { dueLimits, dueStatus, needsTelling, reportDueAt };

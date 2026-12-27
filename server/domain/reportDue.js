'use strict';
// The Terms promise a paid Deep Insights report or personal reading within three days
// of the payment being confirmed. The last day of the three is when somebody is told.

const REPORT_DAYS = 3;
const SOON_HOURS = 24;
const HOUR_MS = 3600 * 1000;
const LIMIT_MS = REPORT_DAYS * 24 * HOUR_MS;

const reportDueAt = (paidAt) => new Date(Date.parse(paidAt) + LIMIT_MS).toISOString();

/** Reports paid at or before these moments are overdue, or due soon. */
const dueLimits = (at) => ({
  overdue: new Date(Date.parse(at) - LIMIT_MS).toISOString(),
  soon: new Date(Date.parse(at) - LIMIT_MS + SOON_HOURS * HOUR_MS).toISOString(),
});

/** @returns {'overdue'|'soon'|'later'} */
function dueStatus(paidAt, at) {
  const paid = Date.parse(paidAt);
  const limits = dueLimits(at);
  if (paid <= Date.parse(limits.overdue)) return 'overdue';
  return paid <= Date.parse(limits.soon) ? 'soon' : 'later';
}

module.exports = { dueLimits, dueStatus, reportDueAt };

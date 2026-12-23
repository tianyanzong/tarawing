'use strict';
// Whether a paid order fits the refund rule in the Terms: within 7 days of
// paying, and not yet used. Only a hint for the admin; refunding stays a click.

const REFUND_DAYS = 7;
const DAY_MS = 24 * 3600 * 1000;

/**
 * @param {{paidAt: string|null, at: string, kind: string|null, used: boolean|null}} input
 *   `kind` is the product kind ('report'|'membership'|'consultation'); `used`
 *   is null when we cannot tell.
 * @returns {{status: 'yes'|'no'|'check', reason: string}}
 */
function refundHint({ paidAt, at, kind, used }) {
  if (!paidAt || !kind) return { status: 'check', reason: 'We cannot tell what this order was for. Check it by hand.' };
  const age = Date.parse(at) - Date.parse(paidAt);
  if (age > REFUND_DAYS * DAY_MS) return { status: 'no', reason: `Paid more than ${REFUND_DAYS} days ago.` };
  if (used === null) return { status: 'check', reason: 'We cannot tell whether it was used. Check it by hand.' };
  if (used) {
    const what = { report: 'The report was already generated.', consultation: 'The consultation was already answered.' };
    return { status: 'no', reason: what[kind] || 'A paid feature was used after this payment.' };
  }
  return { status: 'yes', reason: `Within ${REFUND_DAYS} days and nothing used yet.` };
}

module.exports = { REFUND_DAYS, refundHint };

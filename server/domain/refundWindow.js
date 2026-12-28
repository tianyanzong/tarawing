'use strict';
// Whether a paid order fits the refund rule in the Terms: within 7 days of
// paying and not yet used, or not delivered. Only a hint: a person decides.
// The customer reads the reasons too.

const REFUND_DAYS = 7;
const DAY_MS = 24 * 3600 * 1000;

/**
 * @param {{paidAt: string|null, at: string, kind: string|null, used: boolean|null, owed?: boolean, answerLate?: boolean}} input
 *   `kind` is the product kind ('report'|'membership'|'consultation'); `used`
 *   is null when we cannot tell. `owed`: we have yet to deliver it. `answerLate`: the
 *   report is there, the answer to its follow-up question is not and should be.
 * @returns {{status: 'yes'|'no'|'check', reason: string}}
 */
function refundHint({ paidAt, at, kind, used, owed = false, answerLate = false }) {
  if (!paidAt || !kind) return { status: 'check', reason: 'We cannot tell what this order was for.' };
  if (answerLate) return { status: 'check', reason: 'The report was delivered, but the answer to its follow-up question is late.' };
  const age = Date.parse(at) - Date.parse(paidAt);
  const tooOld = age > REFUND_DAYS * DAY_MS;
  if (tooOld && owed) return { status: 'yes', reason: `Paid more than ${REFUND_DAYS} days ago, but not delivered yet.` };
  if (tooOld) return { status: 'no', reason: `Paid more than ${REFUND_DAYS} days ago.` };
  if (used === null) return { status: 'check', reason: 'We cannot tell whether it was used.' };
  if (used) {
    const what = { report: 'The report was already generated.', consultation: 'The consultation was already answered.' };
    return { status: 'no', reason: what[kind] || 'A paid feature was used after this payment.' };
  }
  return { status: 'yes', reason: `Within ${REFUND_DAYS} days and nothing used yet.` };
}

module.exports = { refundHint };

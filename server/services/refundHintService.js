'use strict';
const { db, now } = require('../db');
const { refundHint } = require('../domain/refundWindow');
const { dueStatus } = require('../domain/reportDue');
const usageRepo = require('../repositories/orderUsage');
const { parseProductCode } = require('./paymentService');

/** What the rule asks about: `used` is null when we cannot tell. A detailed report is made when it is opened, so it is never owed. */
async function usedFacts(database, order, parsed, at) {
  if (parsed.kind === 'consultation') {
    const { used } = await usageRepo.consultationAnswered(database, order.id);
    return { used, owed: !used };
  }
  if (parsed.kind === 'membership') {
    const { used, unknown } = await usageRepo.membershipUseSince(database, { userId: order.user_id, orderId: order.id, sinceIso: order.paid_at });
    return { used: used || (unknown ? null : false) };
  }
  const report = order.reading_id && await usageRepo.reportUsed(database, order.reading_id, parsed.tier);
  if (!report) return { used: null };
  if (parsed.tier !== 'deep_insights') return { used: report.used };
  return {
    used: report.used, owed: !report.used,
    answerLate: report.used && !!report.unanswered_since && dueStatus(report.unanswered_since, at) === 'overdue',
  };
}

/** Whether a paid order fits the refund rule at this moment. */
async function hintFor(database, order, at = now()) {
  const parsed = parseProductCode(order.product_code);
  const facts = parsed ? await usedFacts(database, order, parsed, at) : { used: null };
  return refundHint({ paidAt: order.paid_at, at, kind: parsed?.kind || null, ...facts });
}

/** Adds `refund_hint` to each paid order of a page; other orders are left as they are. */
async function withRefundHints(page) {
  const at = now();
  const items = await Promise.all(page.items.map(async (order) => (
    order.status === 'paid' ? { ...order, refund_hint: await hintFor(db, order, at) } : order
  )));
  return { ...page, items };
}

module.exports = { hintFor, withRefundHints };

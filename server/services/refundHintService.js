'use strict';
const { db, now } = require('../db');
const { refundHint } = require('../domain/refundWindow');
const usageRepo = require('../repositories/orderUsage');
const { parseProductCode } = require('./paymentService');

async function usedFacts(database, order, parsed) {
  if (parsed.kind === 'consultation') return (await usageRepo.consultationAnswered(database, order.id)).used;
  if (parsed.kind === 'membership') {
    const { used, unknown } = await usageRepo.membershipUseSince(database, { userId: order.user_id, orderId: order.id, sinceIso: order.paid_at });
    return used || (unknown ? null : false);
  }
  if (!order.reading_id) return null;
  return (await usageRepo.reportUsed(database, order.reading_id, parsed.tier))?.used ?? null;
}

/** Whether a paid order fits the refund rule at this moment. */
async function hintFor(database, order, at = now()) {
  const parsed = parseProductCode(order.product_code);
  const used = parsed ? await usedFacts(database, order, parsed) : null;
  return refundHint({ paidAt: order.paid_at, at, kind: parsed?.kind || null, used });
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

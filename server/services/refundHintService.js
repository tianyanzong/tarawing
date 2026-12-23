'use strict';
const { db, now } = require('../db');
const { refundHint } = require('../domain/refundWindow');
const usageRepo = require('../repositories/orderUsage');
const { parseProductCode } = require('./paymentService');

async function usedFacts(order, parsed) {
  if (parsed.kind === 'consultation') return (await usageRepo.consultationAnswered(db, order.id)).used;
  if (parsed.kind === 'membership') {
    return (await usageRepo.membershipUsedSince(db, { userId: order.user_id, orderId: order.id, sinceIso: order.paid_at })).used;
  }
  if (!order.reading_id) return null;
  return (await usageRepo.reportUsed(db, order.reading_id, parsed.tier))?.used ?? null;
}

/** Adds `refund_hint` to each paid order of a page; other orders are left as they are. */
async function withRefundHints(page) {
  const at = now();
  const items = await Promise.all(page.items.map(async (order) => {
    if (order.status !== 'paid') return order;
    const parsed = parseProductCode(order.product_code);
    const used = parsed ? await usedFacts(order, parsed) : null;
    return { ...order, refund_hint: refundHint({ paidAt: order.paid_at, at, kind: parsed?.kind || null, used }) };
  }));
  return { ...page, items };
}

module.exports = { withRefundHints };

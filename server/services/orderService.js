'use strict';
const { db, id, now } = require('../db');
const notificationsRepo = require('../repositories/notifications');
const ordersRepo = require('../repositories/orders');
const readingsRepo = require('../repositories/readings');
const { listUserOrders } = require('../repositories/lists');
const { categoryOf } = require('../data/categories');
const { HttpError } = require('../utils/http');
const { getPaymentMethodById, parseProductCode, resolvePriceCents } = require('./paymentService');
const {
  DETAIL_TOBEPAID, canGenerateDeepInsights, isSubmittedOrderStatus, verificationStatusForTier,
} = require('./reportFlowService');
const { detailedReportBundleFor } = require('./reportService');
const { claimReading } = require('./readingService');

const listOrders = (userId, { limit, cursor }) => listUserOrders(db, userId, limit, cursor);

async function getOrder(orderId, userId) {
  const order = await ordersRepo.findForUser(db, orderId, userId);
  if (!order) throw new HttpError(404, 'Order not found.');
  return order;
}

/** Returns `{ created, order }`; an unfinished order for the same report is reused. */
async function createOrder({ readingId, tier }, userId) {
  const reading = await claimReading(readingId, userId);
  const category = categoryOf(reading.type);
  if (!category) throw new HttpError(400, 'This reading type has no purchasable reports.');
  if (tier === 'deep_insights' && !canGenerateDeepInsights(reading.status)) {
    throw new HttpError(400, 'Unlock the detailed report before ordering Deep Insights.');
  }
  const productCode = `${tier}_${category}`;
  const existing = await ordersRepo.findOpen(db, reading.id, productCode);
  if (existing) return { created: false, order: { ...existing, tier, category, reused: true } };

  const amountCents = await resolvePriceCents(db, category, tier);
  const orderId = id('ord');
  await ordersRepo.insertPending(db, { id: orderId, userId, readingId, productCode, amountCents, at: now() });
  return {
    created: true,
    order: { id: orderId, amountCents, currency: 'USD', status: 'pending', tier, category },
  };
}

/** Records that the customer says they paid; an admin still has to verify it. */
async function submitPayment(orderId, userId, paymentMethodId) {
  const order = await getOrder(orderId, userId);
  if (order.status === 'paid') throw new HttpError(400, 'This payment is already verified.');
  if (isSubmittedOrderStatus(order.status)) return { ...order, alreadySubmitted: true };
  if (!['pending', 'failed'].includes(order.status)) {
    throw new HttpError(400, 'This order cannot be submitted for payment verification.');
  }

  const parsed = parseProductCode(order.product_code);
  if (!parsed) throw new HttpError(400, 'Unsupported order product.');
  const method = await getPaymentMethodById(db, paymentMethodId);
  if (!method) throw new HttpError(400, 'Select an enabled payment method with a QR code.');

  if (order.reading_id) {
    const reading = await readingsRepo.findStatusById(db, order.reading_id);
    if (!reading) throw new HttpError(400, 'The reading for this order no longer exists.');
    if (parsed.tier === 'deep_insights' && !canGenerateDeepInsights(reading.status)) {
      throw new HttpError(400, 'Deep Insights requires a verified detailed-report payment.');
    }
  }

  const status = verificationStatusForTier(parsed.tier);
  const at = now();
  await db.tx(async (tx) => {
    await ordersRepo.markSubmitted(tx, order.id, { status, channel: `qr:${method.id}`, at });

    if (order.reading_id && parsed.tier === 'detail') {
      const reading = await readingsRepo.findById(tx, order.reading_id);
      await readingsRepo.saveDetailedReport(tx, order.reading_id, {
        status: DETAIL_TOBEPAID, ...detailedReportBundleFor(reading), at,
      });
    }

    await notificationsRepo.insertNotification(tx, {
      id: id('ntf'), userId, type: 'payment',
      message: 'Your payment was submitted and is waiting for admin verification.', at,
    });
  });

  const updated = await ordersRepo.findById(db, order.id);
  return { ...updated, paymentMethod: method.name };
}

async function refundOrder(orderId, userId) {
  const order = await getOrder(orderId, userId);
  if (order.status !== 'paid') throw new HttpError(400, 'Only paid orders can be refunded.');
  await ordersRepo.markRefunded(db, order.id, now());
}

module.exports = { createOrder, getOrder, listOrders, refundOrder, submitPayment };

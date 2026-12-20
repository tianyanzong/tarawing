'use strict';
// Admin-side verification and refunds of manual QR payments.
const { db, id, now } = require('../db');
const auditLogsRepo = require('../repositories/auditLogs');
const notificationsRepo = require('../repositories/notifications');
const ordersRepo = require('../repositories/orders');
const readingsRepo = require('../repositories/readings');
const { listAdminOrders } = require('../repositories/lists');
const { HttpError } = require('../utils/http');
const { logger } = require('../utils/logger');
const { recordAuditEvent } = require('./auditService');
const { finishDeepInsightsPayment } = require('./deepInsightsService');
const { activateByOrder, noticeToAdmin } = require('./consultationService');
const { grantPurchase } = require('./membershipService');
const { parseProductCode } = require('./paymentService');
const { emailCustomer, inBackground } = require('./paymentNoticeService');
const {
  DETAIL_PAID, DETAIL_TOBEPAID, DETAIL_UNPAID, isSubmittedOrderStatus, orderReference,
} = require('./reportFlowService');
const { notifyReportReady } = require('./reportNotificationService');
const { detailedReportBundleFor } = require('./reportService');

const membershipsRepo = require('../repositories/memberships');
const listOrdersForAdmin = (filters) => listAdminOrders(db, filters);

async function deleteOrder(orderId, admin) {
  const { rowCount } = await ordersRepo.softDelete(db, orderId, now());
  if (!rowCount) throw new HttpError(404, 'Order not found.');
  await recordAuditEvent(db, { eventType: 'order.remove', message: 'Removed an order from the list.', admin, target: orderId });
}

async function restoreOrder(orderId, admin) {
  const { rowCount } = await ordersRepo.restore(db, orderId, now());
  if (!rowCount) throw new HttpError(404, 'Order not found.');
  await recordAuditEvent(db, { eventType: 'order.restore', message: 'Restored a removed order.', admin, target: orderId });
}

async function findActiveOrder(orderId) {
  const order = await ordersRepo.findActiveById(db, orderId);
  if (!order) throw new HttpError(404, 'Order not found.');
  return order;
}

async function verifyPayment(orderId, admin) {
  const order = await findActiveOrder(orderId);
  if (order.status === 'paid') return { order, alreadyVerified: true };
  if (!isSubmittedOrderStatus(order.status)) {
    throw new HttpError(400, 'Only submitted QR payments can be verified.');
  }

  const parsed = parseProductCode(order.product_code);
  const forReading = parsed?.kind === 'report';
  if (!parsed || (forReading && !order.reading_id)) {
    throw new HttpError(400, 'The order is missing its report details.');
  }

  const at = now();
  let granted = null;
  let opened = false;
  const settledElsewhere = await db.tx(async (tx) => {
    const { rowCount } = await ordersRepo.markPaid(tx, order.id, at);
    // Another request settled it after it was read above.
    if (!rowCount) return ordersRepo.findById(tx, order.id);
    if (parsed.kind === 'membership') granted = await grantPurchase(tx, order);
    if (parsed.kind === 'consultation') opened = await activateByOrder(tx, order);
    if (!forReading) {
      await auditLogsRepo.insertAdminAction(tx, {
        id: id('log'), admin, action: 'payment.verify', target: order.id,
        meta: { productCode: order.product_code, amountCents: order.amount_cents, userId: order.user_id },
        at,
      });
      return null;
    }
    const reading = await readingsRepo.findByIdForUpdate(tx, order.reading_id);
    if (!reading) throw new Error('Reading not found for verified order.');

    if (parsed.tier === 'detail') {
      await readingsRepo.saveDetailedReport(tx, reading.id, {
        status: DETAIL_PAID, ...detailedReportBundleFor(reading), at,
      });
    }

    await auditLogsRepo.insertAdminAction(tx, {
      id: id('log'), admin, action: 'payment.verify', target: order.id,
      meta: { productCode: order.product_code, amountCents: order.amount_cents, userId: order.user_id },
      at,
    });
    return null;
  });

  if (settledElsewhere) {
    if (settledElsewhere.status === 'paid') return { order: settledElsewhere, alreadyVerified: true };
    throw new HttpError(400, 'Only submitted QR payments can be verified.');
  }

  if (granted) {
    inBackground(emailCustomer(db, order.user_id, {
      subject: 'Your Tarawing membership is active', lines: [granted.message], path: '/membership',
    }));
  } else if (opened) {
    noticeToAdmin();
  } else if (!forReading) {
    // Nothing more to do for the customer yet.
  } else if (parsed.tier === 'detail') {
    await notifyReportReady(db, order.reading_id, order.user_id, 'detail');
  } else {
    // Writing the report can take longer than the request may. Until it is
    // saved, or if it fails, the order stays in the admin's Deep Insights queue.
    finishDeepInsightsPayment(order, order.user_id, db).catch((err) => {
      logger.error('Deep Insights generation failed after verified payment', { err, orderId: order.id });
    });
  }

  return { order: await ordersRepo.findById(db, order.id), verified: true };
}

async function rejectPayment(orderId, admin, reason = '') {
  const order = await findActiveOrder(orderId);
  if (!isSubmittedOrderStatus(order.status)) {
    throw new HttpError(400, 'Only submitted QR payments can be rejected.');
  }
  const parsed = parseProductCode(order.product_code);
  const at = now();

  await db.tx(async (tx) => {
    const { rowCount } = await ordersRepo.markFailed(tx, order.id, reason || null, at);
    if (!rowCount) throw new HttpError(400, 'Only submitted QR payments can be rejected.');
    if (parsed?.tier === 'detail' && order.reading_id) {
      await readingsRepo.changeStatus(tx, order.reading_id, { from: DETAIL_TOBEPAID, to: DETAIL_UNPAID, at });
    }
    await auditLogsRepo.insertAdminAction(tx, {
      id: id('log'), admin, action: 'payment.reject', target: order.id,
      meta: { productCode: order.product_code, amountCents: order.amount_cents, reason },
      at,
    });
  });

  const message = [
    `Your payment for order ${orderReference(order.id)} could not be verified.`,
    reason ? `Reason: ${reason}` : '',
    'Please check the payment details and try again.',
  ].filter(Boolean).join(' ');
  inBackground(emailCustomer(db, order.user_id, {
    subject: 'We could not verify your Tarawing payment',
    lines: [message],
    path: order.reading_id ? `/readings/${order.reading_id}` : '/dashboard',
  }));
  await notificationsRepo.insertNotification(db, {
    id: id('ntf'), userId: order.user_id, type: 'payment',
    message,
    at,
  });
}

/** Takes the reading back to unpaid, unless another detail payment still covers it. */
async function revokeDetailPayment(tx, order, at) {
  await readingsRepo.findByIdForUpdate(tx, order.reading_id);
  if (await ordersRepo.findPaid(tx, order.reading_id, order.product_code)) return;
  await readingsRepo.changeStatus(tx, order.reading_id, { from: DETAIL_PAID, to: DETAIL_UNPAID, at });
}

function refundNotice(parsed, short = false) {
  if (parsed?.kind === 'membership') return short ? 'That membership has ended.' : 'Your membership payment was marked as refunded. That membership has ended.';
  if (parsed?.kind === 'consultation') return short ? 'That consultation no longer counts as paid.' : 'Your consultation payment was marked as refunded.';
  return short ? 'That report no longer counts as paid.' : 'Your report payment was marked as refunded. That report no longer counts as paid.';
}

/** Records a refund the admin has made by hand; no money moves here. */
async function refundPayment(orderId, admin) {
  const order = await findActiveOrder(orderId);
  const parsed = parseProductCode(order.product_code);
  const at = now();

  await db.tx(async (tx) => {
    const { rowCount } = await ordersRepo.markRefunded(tx, order.id, at);
    if (!rowCount) throw new HttpError(400, 'Only paid orders can be refunded.');
    if (parsed?.tier === 'detail' && order.reading_id) {
      await revokeDetailPayment(tx, order, at);
    }
    // Only the period this order bought ends; other sources of membership stand.
    if (parsed?.kind === 'membership') await membershipsRepo.endByOrder(tx, order.id, at);
    await auditLogsRepo.insertAdminAction(tx, {
      id: id('log'), admin, action: 'payment.refund', target: order.id,
      meta: { productCode: order.product_code, amountCents: order.amount_cents, userId: order.user_id },
      at,
    });
    await notificationsRepo.insertNotification(tx, {
      id: id('ntf'), userId: order.user_id, type: 'payment',
      message: refundNotice(parsed),
      at,
    });
  });

  inBackground(emailCustomer(db, order.user_id, {
    subject: 'Your Tarawing payment was marked as refunded',
    lines: [`Order ${orderReference(order.id)} was marked as refunded. ${refundNotice(parsed, true)}`],
    path: order.reading_id ? `/readings/${order.reading_id}` : '/dashboard',
  }));

  return { order: await ordersRepo.findById(db, order.id), refunded: true };
}

module.exports = {
  deleteOrder, listOrdersForAdmin, refundPayment, rejectPayment, restoreOrder, verifyPayment,
};

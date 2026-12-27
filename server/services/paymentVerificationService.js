'use strict';
// Admin-side verification and refunds of manual QR payments.
const { db, id, now } = require('../db');
const auditLogsRepo = require('../repositories/auditLogs');
const notificationsRepo = require('../repositories/notifications');
const ordersRepo = require('../repositories/orders');
const readingsRepo = require('../repositories/readings');
const { listAdminOrders } = require('../repositories/lists');
const { HttpError } = require('../utils/http');
const { recordAuditEvent } = require('./auditService');
const { withRefundHints } = require('./refundHintService');
const { withRequests } = require('./refundRequestService');
const { createRefund } = require('./stripeClient');
const { stopSubscription } = require('./stripeSubscriptionService');
const { queueAfterPayment } = require('./deepInsightsService');
const { activateByOrder, noticeToAdmin } = require('./consultationService');
const { grantPurchase } = require('./membershipService');
const { parseProductCode } = require('./paymentService');
const { HOLD_MS } = require('../domain/promo');
const { later } = require('./promoHoldService');
const { emailCustomer, inBackground } = require('./paymentNoticeService');
const {
  DETAIL_PAID, DETAIL_TOBEPAID, DETAIL_UNPAID, isSubmittedOrderStatus, orderReference,
} = require('./reportFlowService');
const { notifyReportReady } = require('./reportNotificationService');
const { detailedReportBundleFor } = require('./reportService');

const membershipsRepo = require('../repositories/memberships');
const requestsRepo = require('../repositories/refundRequests');

async function listOrdersForAdmin(filters) {
  const page = await withRefundHints(await listAdminOrders(db, filters));
  return { ...page, items: await withRequests(page.items) };
}

async function deleteOrder(orderId, admin) {
  await db.tx(async (tx) => {
    if (!(await ordersRepo.lockById(tx, orderId))) throw new HttpError(404, 'Order not found.');
    if ((await requestsRepo.findForOrder(tx, orderId))?.status === 'open') {
      throw new HttpError(409, 'The customer has asked for a refund. Refund or decline it first.');
    }
    await ordersRepo.softDelete(tx, orderId, now());
  });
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

/**
 * Marks an order paid and does what paying earns: opens the membership, the
 * consultation or the report. An admin does it for a QR payment (the order is
 * submitted); a verified Stripe webhook does it with `gateway` (the order is
 * still pending). An order a code made free is finished by the customer, with `amountCents` 0
 * and an `action` of its own for the audit log. Only the request that changes the row does the rest.
 */
async function settleOrder(order, parsed, {
  admin = null, gateway = false, channel = null, amountCents = null, action = gateway ? 'payment.stripe' : 'payment.verify',
} = {}) {
  const forReading = parsed?.kind === 'report';
  const at = now();
  let granted = null;
  let opened = false;
  const settledElsewhere = await db.tx(async (tx) => {
    const { rowCount } = await ordersRepo.markPaid(tx, order.id, at, { gateway, channel, amountCents });
    // Another request settled it after it was read above.
    if (!rowCount) return ordersRepo.findById(tx, order.id);
    if (parsed.kind === 'membership') granted = await grantPurchase(tx, order);
    if (parsed.kind === 'consultation') opened = await activateByOrder(tx, order);
    if (!forReading) {
      await auditLogsRepo.insertAdminAction(tx, {
        id: id('log'), admin, action, target: order.id,
        meta: { productCode: order.product_code, amountCents: order.amount_cents, userId: order.user_id },
        at,
      });
      return null;
    }
    const reading = await readingsRepo.lockSource(tx, order.reading_id);
    if (!reading) throw new HttpError(409, 'The reading this order was for has been deleted.');

    if (parsed.tier === 'detail') {
      await readingsRepo.saveDetailedReport(tx, reading.id, {
        status: DETAIL_PAID, ...detailedReportBundleFor(reading), at,
      });
    } else {
      // Queued with the payment, so a paid report is never forgotten by a restart.
      await queueAfterPayment(tx, reading, order.user_id);
    }

    await auditLogsRepo.insertAdminAction(tx, {
      id: id('log'), admin, action, target: order.id,
      meta: { productCode: order.product_code, amountCents: order.amount_cents, userId: order.user_id },
      at,
    });
    return null;
  });

  if (settledElsewhere) {
    if (settledElsewhere.status === 'paid') return { order: settledElsewhere, alreadyVerified: true };
    throw new HttpError(400, gateway ? 'This order can no longer be paid.' : 'Only submitted QR payments can be verified.');
  }

  if (granted) {
    inBackground(emailCustomer(db, order.user_id, {
      subject: 'Your Tarawing membership is active', lines: [granted.message], path: '/membership',
    }));
  } else if (opened) {
    noticeToAdmin();
  } else if (parsed.tier === 'detail') {
    await notifyReportReady(db, order.reading_id, order.user_id, 'detail');
  }

  return { order: await ordersRepo.findById(db, order.id), verified: true };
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

  return settleOrder(order, parsed, { admin });
}

async function rejectPayment(orderId, admin, reason = '') {
  const order = await findActiveOrder(orderId);
  if (!isSubmittedOrderStatus(order.status)) {
    throw new HttpError(400, 'Only submitted QR payments can be rejected.');
  }
  const parsed = parseProductCode(order.product_code);
  const at = now();

  await db.tx(async (tx) => {
    const { rowCount } = await ordersRepo.markFailed(tx, order.id, reason || null, at, later(at, HOLD_MS));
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
  await readingsRepo.lockById(tx, order.reading_id);
  if (await ordersRepo.findPaid(tx, order.reading_id, order.product_code)) return;
  await readingsRepo.changeStatus(tx, order.reading_id, { from: DETAIL_PAID, to: DETAIL_UNPAID, at });
}

function refundNotice(parsed, short = false) {
  if (parsed?.kind === 'membership') return short ? 'That membership has ended.' : 'Your membership payment was marked as refunded. That membership has ended.';
  if (parsed?.kind === 'consultation') return short ? 'That consultation no longer counts as paid.' : 'Your consultation payment was marked as refunded.';
  return short ? 'That report no longer counts as paid.' : 'Your report payment was marked as refunded. That report no longer counts as paid.';
}

/**
 * Ends what an order earned and tells the customer. Money is not moved here: for
 * a QR payment the admin has refunded by hand; for a card payment this is called
 * after Stripe has refunded (or told us it did).
 */
async function applyRefund(order, { admin = null, source = 'admin' } = {}) {
  const parsed = parseProductCode(order.product_code);
  const at = now();

  await db.tx(async (tx) => {
    const { rowCount } = await ordersRepo.markRefunded(tx, order.id, at);
    if (!rowCount) throw new HttpError(400, 'Only paid orders can be refunded.');
    if (parsed?.tier === 'detail' && order.reading_id) {
      await revokeDetailPayment(tx, order, at);
    }
    await requestsRepo.approve(tx, order.id, admin?.id || null, at);
    // Only the period this order bought ends; other sources of membership stand.
    if (parsed?.kind === 'membership') await membershipsRepo.endByOrder(tx, order.id, at);
    await auditLogsRepo.insertAdminAction(tx, {
      id: id('log'), admin, action: 'payment.refund', target: order.id,
      meta: { productCode: order.product_code, amountCents: order.amount_cents, userId: order.user_id, source },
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

/**
 * An admin's refund. A card payment is refunded at Stripe first; if that fails, the order does not change.
 * A membership's subscription ends too, whichever of its payments is refunded.
 */
async function refundPayment(orderId, admin) {
  const order = await findActiveOrder(orderId);
  if (order.channel === 'stripe' && order.status === 'paid') {
    if (!order.stripe_payment_intent) throw new HttpError(400, 'Stripe has not reported this card payment yet. Try again shortly.');
    // Before the money goes back: if the renewals cannot be stopped, nothing has changed and it can be tried again.
    if (order.stripe_subscription_id) await stopSubscription(order.stripe_subscription_id);
    await createRefund({ payment_intent: order.stripe_payment_intent }, `refund:${order.id}`);
    // Stripe's own message can get here first and record the refund before this request does.
    const current = await ordersRepo.findById(db, order.id);
    if (current.status === 'refunded') return { order: current, refunded: true };
  }
  return applyRefund(order, { admin, source: order.channel === 'stripe' ? 'stripe' : 'admin' });
}

module.exports = {
  applyRefund, deleteOrder, listOrdersForAdmin, refundPayment, rejectPayment, restoreOrder, settleOrder, verifyPayment,
};

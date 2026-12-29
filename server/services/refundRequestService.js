'use strict';
// A customer asks for a refund on the site and an admin decides. Asking changes
// nothing about the order; refunding it (paymentVerificationService) ends the request.
const { db, id, now } = require('../db');
const { crisisSupport } = require('../domain/safety/crisis');
const ordersRepo = require('../repositories/orders');
const requestsRepo = require('../repositories/refundRequests');
const { HttpError } = require('../utils/http');
const { recordAuditEvent } = require('./auditService');
const { emailAdmin, emailCustomer, inBackground } = require('./paymentNoticeService');
const { hintFor } = require('./refundHintService');
const { orderReference } = require('./reportFlowService');
const { orderLink, sendNotice } = require('./notificationService');

/** What the customer is told; who decided stays inside. */
const customerRequest = (row) => row && {
  status: row.status, reason: row.reason, reply: row.reply, hint_status: row.hint_status,
  created_at: row.created_at, decided_at: row.decided_at,
};

const refuse = (earlier) => new HttpError(409, earlier.status === 'open'
  ? 'You have already asked for a refund of this order.'
  : 'We have already answered a refund request for this order. Please contact support.');

/** Returns `{ request, support }`; `support` is where to get help when the reason sounds like a crisis. */
async function requestRefund(orderId, userId, { reason = '' } = {}) {
  const support = crisisSupport(reason, { reading: false });
  const row = await db.tx(async (tx) => {
    // Refunding or removing the order waits here, and so does a second request.
    const order = await ordersRepo.lockForUser(tx, orderId, userId);
    if (!order) throw new HttpError(404, 'Order not found.');
    if (order.status !== 'paid' || order.amount_cents <= 0) throw new HttpError(400, 'Only an order you have paid for can be refunded.');
    const earlier = await requestsRepo.findForOrder(tx, order.id);
    if (earlier) throw refuse(earlier);
    const at = now();
    return requestsRepo.insertRequest(tx, {
      id: id('rfr'), orderId: order.id, userId, reason: support ? null : reason || null, hint: await hintFor(tx, order, at), at,
    });
  });
  inBackground(emailAdmin(db, {
    subject: `Refund requested: ${orderReference(orderId)}`,
    lines: ['A customer has asked for a refund. Refund or decline it in Orders.'],
    path: '/admin/orders?status=refund_requested',
  }));
  return { request: customerRequest(row), support };
}

async function withdrawRefund(orderId, userId) {
  const { rowCount } = await requestsRepo.withdraw(db, orderId, userId, now());
  if (!rowCount) throw new HttpError(404, 'There is no open refund request for this order.');
}

async function declineRefund(orderId, admin, reply) {
  const order = await ordersRepo.findById(db, orderId);
  if (!order) throw new HttpError(404, 'Order not found.');
  const message = `Your refund request for order ${orderReference(orderId)} was declined. Reason: ${reply}`;
  await db.tx(async (tx) => {
    const at = now();
    const { rowCount } = await requestsRepo.decide(tx, orderId, { status: 'declined', reply, adminId: admin.id, at });
    if (!rowCount) throw new HttpError(409, 'There is no open refund request for this order.');
    await recordAuditEvent(tx, {
      eventType: 'payment.refund_declined', message: 'Declined a refund request.', admin, target: orderId,
    });
    await sendNotice(tx, 'refund_declined', {
      userId: order.user_id, link: orderLink(order), at, variables: { order: orderReference(orderId), reason: `Reason: ${reply}` },
    });
  });
  inBackground(emailCustomer(db, order.user_id, {
    subject: 'About your Tarawing refund request',
    lines: [message, 'If you think this is wrong, contact support and give the order number.'],
    path: '/dashboard',
  }));
}

/** Adds `refund_request` (or null) to every order of a page, with one question for all of them. */
async function withRequests(items, view = (row) => row) {
  const rows = items.length ? await requestsRepo.listForOrders(db, items.map((order) => order.id)) : [];
  const byOrder = new Map(rows.map((row) => [row.order_id, row]));
  return items.map((order) => ({ ...order, refund_request: view(byOrder.get(order.id) || null) }));
}

/** Delivering now would turn an unused order into a used one before anybody decided. */
async function refuseWhileRefundOpen({ orderId, readingId }) {
  const open = readingId
    ? await requestsRepo.findOpenForReading(db, readingId)
    : (await requestsRepo.findForOrder(db, orderId))?.status === 'open';
  if (open) throw new HttpError(409, 'The customer has asked for a refund. Refund or decline it in Orders first.');
}

module.exports = { customerRequest, declineRefund, refuseWhileRefundOpen, requestRefund, withRequests, withdrawRefund };

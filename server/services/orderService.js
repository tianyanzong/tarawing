'use strict';
const { db, id, now } = require('../db');
const notificationsRepo = require('../repositories/notifications');
const ordersRepo = require('../repositories/orders');
const readingsRepo = require('../repositories/readings');
const usersRepo = require('../repositories/users');
const { listUserOrders } = require('../repositories/lists');
const { categoryOf } = require('../domain/readingTypes');
const { planPrice } = require('../domain/membership');
const { crisisSupport } = require('../domain/safety/crisis');
const { HttpError } = require('../utils/http');
const { queueAfterPayment } = require('./deepInsightsService');
const { getPaymentMethodById, parseProductCode } = require('./paymentService');
const { getMembershipSettings } = require('./membershipSettingsService');
const { priceFor } = require('./pricingService');
const { keepCode, pricedAgain } = require('./promoHoldService');
const { detailTerms } = require('./detailAccessService');
const { customerOrder } = require('./orderView');
const { hintFor } = require('./refundHintService');
const { customerRequest, withRequests } = require('./refundRequestService');
const { emailAdmin, inBackground } = require('./paymentNoticeService');
const { isSubmittedOrderStatus, orderReference, verificationStatusForTier } = require('./reportFlowService');
const { claimReading } = require('./readingService');
const { refuseSecondMembership, reportSecondMembership } = require('./secondMembershipService');
const { leaveCardPage, leaveOtherPlans } = require('./stripeCheckoutService');

async function listOrders(userId, { limit, cursor }) {
  const page = await listUserOrders(db, userId, limit, cursor);
  return { ...page, items: await withRequests(page.items.map((row) => customerOrder(row)), customerRequest) };
}

async function findOrder(orderId, userId) {
  const order = await ordersRepo.findForUser(db, orderId, userId);
  if (!order) throw new HttpError(404, 'Order not found.');
  return order;
}

/** One order; a paid one says whether it fits the refund rule now. */
async function getOrder(orderId, userId) {
  const order = await findOrder(orderId, userId);
  const [shown] = await withRequests([customerOrder(order)], customerRequest);
  return order.status === 'paid' ? { ...shown, refund_hint: await hintFor(db, order) } : shown;
}

/** Reuses the unfinished order found under a lock, or adds one: `{ existing }` or `{ orderId }`. */
async function openOrder(tx, existing, values) {
  if (!existing) {
    const orderId = id('ord');
    await ordersRepo.insertPending(tx, { id: orderId, ...values, at: now() });
    return { orderId };
  }
  // Until the customer says they paid, the order costs what is asked now.
  const current = await ordersRepo.lockById(tx, existing.id);
  if (!['pending', 'failed'].includes(current.status)) return { existing: current };
  const at = now();
  // A discount code the order has stays on it for as long as it can be used.
  const priced = await pricedAgain(tx, current, {
    baseCents: values.listPriceCents, cents: values.amountCents, discountPercent: values.discountPercent,
  }, at);
  await ordersRepo.reprice(tx, current.id, priced, at);
  return { existing: await ordersRepo.findById(tx, current.id) };
}

/** Returns `{ created, order }`; an unfinished order for the same report is reused. */
async function createOrder({ readingId, tier }, userId) {
  const reading = await claimReading(readingId, userId);
  const category = categoryOf(reading.type);
  if (!category) throw new HttpError(400, 'This reading type has no purchasable reports.');
  const support = crisisSupport(reading.question);
  if (support) throw new HttpError(422, support, { code: 'SUPPORT' });
  const productCode = `${tier}_${category}`;
  if (await ordersRepo.findPaid(db, reading.id, productCode)) {
    throw new HttpError(400, 'This report is already paid for.');
  }
  if (tier === 'detail') {
    if (reading.status === 'detail_unpaid' || reading.status === 'detail_paid') throw new HttpError(400, 'This report is already open.');
    if ((await detailTerms(userId, category)).free) throw new HttpError(400, 'This detailed report is free for you: open it without paying.');
  }

  const price = await priceFor(userId, productCode);
  const amountCents = price.cents;
  const priced = { amountCents, listPriceCents: price.baseCents, discountPercent: price.discountPercent };
  if (amountCents === 0) return createFreeOrder({ reading, productCode, tier, category, price, userId });

  const { existing, orderId } = await db.tx(async (tx) => {
    // Requests that arrive together wait here, so the second finds the first one's order.
    await readingsRepo.lockById(tx, reading.id);
    return openOrder(tx, await ordersRepo.findOpen(tx, reading.id, productCode), { userId, readingId, productCode, ...priced });
  });
  if (existing) {
    return {
      created: false,
      order: customerOrder(existing, { tier, category, reference: orderReference(existing.id), reused: true }),
    };
  }

  return {
    created: true,
    order: {
      id: orderId, amountCents, currency: 'USD', status: 'pending', tier, category, reference: orderReference(orderId),
    },
  };
}

/** Returns `{ created, order }`; the customer's unfinished order for the same plan is reused. */
async function createMembershipOrder({ level, period }, userId) {
  const productCode = `membership_${level}_${period}`;
  const amountCents = planPrice(await getMembershipSettings(db), level, period);
  // A plan the admin priced at nothing is not for sale; the trial and gifts are the free ways in.
  if (amountCents <= 0) throw new HttpError(400, 'This plan is not available.');
  await refuseSecondMembership(userId, productCode);
  const { existing, orderId } = await db.tx(async (tx) => {
    await usersRepo.lock(tx, userId);
    return openOrder(tx, await ordersRepo.findOpenForUser(tx, userId, productCode), {
      userId, productCode, amountCents, listPriceCents: amountCents, discountPercent: 0,
    });
  });
  if (existing) {
    return { created: false, order: customerOrder(existing, { reference: orderReference(existing.id), reused: true }) };
  }
  return { created: true, order: customerOrder(await ordersRepo.findById(db, orderId), { reference: orderReference(orderId) }) };
}

/**
 * A product the membership makes free is not paid for: the order is recorded as
 * paid at 0 and the report goes to the writing queue like any paid one.
 */
async function createFreeOrder({ reading, productCode, tier, category, price, userId }) {
  const at = now();
  const free = { listPriceCents: price.baseCents, discountPercent: price.discountPercent, at };
  const { orderId, alreadyPaid } = await db.tx(async (tx) => {
    // The lock that deleting the reading takes: two requests together make one order.
    const locked = await readingsRepo.lockById(tx, reading.id);
    if (await ordersRepo.findPaid(tx, reading.id, productCode)) return { alreadyPaid: true };
    const open = await ordersRepo.findOpen(tx, reading.id, productCode);
    if (open && isSubmittedOrderStatus(open.status)) return { orderId: open.id, submitted: true };
    if (open) {
      const { rowCount } = await ordersRepo.settleFree(tx, open.id, free);
      if (rowCount) {
        await queueAfterPayment(tx, locked, userId);
        return { orderId: open.id };
      }
    }
    const newId = id('ord');
    await ordersRepo.insertFree(tx, { id: newId, userId, readingId: reading.id, productCode, ...free });
    await queueAfterPayment(tx, locked, userId);
    return { orderId: newId };
  });
  if (alreadyPaid) throw new HttpError(400, 'This report is already paid for.');
  const order = await ordersRepo.findById(db, orderId);
  if (order.status !== 'paid') {
    return { created: false, order: customerOrder(order, { tier, category, reference: orderReference(order.id), reused: true }) };
  }
  return {
    created: true,
    order: customerOrder(order, { tier, category, reference: orderReference(order.id), free: true }),
  };
}

/** Records that the customer says they paid; an admin still has to verify it. */
async function submitPayment(orderId, userId, { paymentMethodId, paymentReference }) {
  const order = await findOrder(orderId, userId);
  if (order.status === 'paid') throw new HttpError(400, 'This payment is already verified.');
  if (order.amount_cents === 0) throw new HttpError(400, 'This order costs nothing: there is no payment to submit.');
  if (isSubmittedOrderStatus(order.status)) return customerOrder(order, { alreadySubmitted: true });
  if (!['pending', 'failed'].includes(order.status)) {
    throw new HttpError(400, 'This order cannot be submitted for payment verification.');
  }

  const parsed = parseProductCode(order.product_code);
  if (!parsed) throw new HttpError(400, 'Unsupported order product.');
  const method = await getPaymentMethodById(db, paymentMethodId);
  if (!method) throw new HttpError(400, 'Select an enabled payment method with a QR code.');

  // A membership or a consultation belongs to the account, not to a reading.
  const forReading = parsed.kind === 'report';
  if (forReading && (!order.reading_id || !(await readingsRepo.findStatusById(db, order.reading_id)))) {
    throw new HttpError(400, 'The reading for this order no longer exists.');
  }

  const cardPage = await leaveCardPage(order);
  // A code that ran out meanwhile may be somebody else's by now: the customer is told of the price first.
  await keepCode(order);
  const status = verificationStatusForTier(forReading ? parsed.tier : parsed.kind);
  const at = now();
  const submitted = await db.tx(async (tx) => {
    // Shares the lock deleteReading takes, so one of the two waits for the other.
    if (forReading && !(await readingsRepo.lockById(tx, order.reading_id))) {
      throw new HttpError(400, 'The reading for this order no longer exists.');
    }
    const { rowCount } = await ordersRepo.markSubmitted(tx, order.id, {
      status, channel: `qr:${method.id}`, methodName: method.name, reference: paymentReference || null, cardPage, at,
    });
    if (!rowCount) return false;

    await notificationsRepo.insertNotification(tx, {
      id: id('ntf'), userId, type: 'payment',
      message: 'Your payment was submitted and is waiting for admin verification.', at,
    });
    return true;
  });

  if (!submitted) {
    const current = await findOrder(orderId, userId);
    if (isSubmittedOrderStatus(current.status)) return customerOrder(current, { alreadySubmitted: true });
    if (['pending', 'failed'].includes(current.status)) {
      throw new HttpError(409, 'A card payment page was opened meanwhile. Try again.');
    }
    throw new HttpError(400, 'This order cannot be submitted for payment verification.');
  }

  if (parsed.kind === 'membership') {
    await leaveOtherPlans(order);
    await reportSecondMembership(order);
  }

  inBackground(emailAdmin(db, {
    subject: `Payment to verify: ${orderReference(order.id)}`,
    lines: [
      `Order ${orderReference(order.id)} for $${(order.amount_cents / 100).toFixed(2)} was submitted via ${method.name}.`,
      paymentReference ? `Customer's payment reference: ${paymentReference}` : 'The customer gave no payment reference.',
    ],
    path: '/admin/orders',
  }));

  const updated = await ordersRepo.findById(db, order.id);
  return customerOrder(updated, { paymentMethod: method.name });
}

module.exports = { createMembershipOrder, createOrder, getOrder, listOrders, submitPayment };

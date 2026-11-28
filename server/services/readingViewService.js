'use strict';
const { db } = require('../db');
const ordersRepo = require('../repositories/orders');
const { categoryOf } = require('../data/categories');
const { resolvePriceCents } = require('./paymentService');
const {
  DEEP_INSIGHTS_TOBEPAID, DETAIL_TOBEPAID, detailAccessFromStatus,
} = require('./reportFlowService');

const NO_DETAIL_PAYMENT = Object.freeze({ orderId: null, orderStatus: null, amountCents: null });
const NO_DEEP_INSIGHTS = Object.freeze({
  ordered: false,
  paid: false,
  ready: false,
  pending: false,
  submitted: false,
  report: null,
  orderId: null,
  orderStatus: null,
});

function detailPaymentView(order) {
  if (!order) return { ...NO_DETAIL_PAYMENT };
  return {
    orderId: ['pending', DETAIL_TOBEPAID, 'failed'].includes(order.status) ? order.id : null,
    orderStatus: order.status,
    amountCents: order.amount_cents,
  };
}

function deepInsightsView(order, reading) {
  if (!order) return { ...NO_DEEP_INSIGHTS };
  // A refunded order is finished: the customer starts over with a new one.
  if (order.status === 'refunded') return { ...NO_DEEP_INSIGHTS, orderStatus: order.status };
  const paid = order.status === 'paid';
  return {
    ordered: true,
    paid,
    ready: paid && !!reading.deep_insights_report,
    pending: paid && !reading.deep_insights_report,
    submitted: order.status === DEEP_INSIGHTS_TOBEPAID,
    report: paid ? (reading.deep_insights_report || null) : null,
    orderId: !paid ? order.id : null,
    orderStatus: order.status,
  };
}

/**
 * The single "access summary" view the whole report pipeline UI is built
 * on: what's free (simpleReport), what's paid-and-unlocked (detailedReport),
 * and where the Deep Insights order stands (ordered/paid/ready/pending),
 * plus the live price for each tier so the client never hardcodes money.
 */
async function buildReadingView(r, forUserId) {
  const category = categoryOf(r.type);
  const owned = !r.user_id || r.user_id === forUserId;
  const detailAccess = detailAccessFromStatus(r.status);

  let detailPayment = { ...NO_DETAIL_PAYMENT };
  let deepInsights = { ...NO_DEEP_INSIGHTS };
  if (category) {
    detailPayment = detailPaymentView(await ordersRepo.findLatest(db, r.id, `detail_${category}`));
    deepInsights = deepInsightsView(await ordersRepo.findLatest(db, r.id, `deep_insights_${category}`), r);
  }

  const pricing = category ? {
    detailCents: await resolvePriceCents(db, category, 'detail'),
    deepInsightsCents: await resolvePriceCents(db, category, 'deep_insights'),
  } : null;

  return {
    id: r.id, type: r.type, category, question: r.question, status: r.status,
    createdAt: r.created_at, owned,
    resultBasic: owned ? r.result_basic : null,
    simpleReport: owned ? (r.simple_report || null) : null,
    detailedUnlocked: detailAccess.accessible,
    detailedPaid: detailAccess.paid,
    detailedReport: (owned && detailAccess.accessible) ? r.detailed_report : null,
    detailPayment,
    deepInsights: owned ? deepInsights : { ...NO_DEEP_INSIGHTS },
    pricing,
  };
}

module.exports = { buildReadingView };

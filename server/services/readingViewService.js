'use strict';
const { db, now } = require('../db');
const ordersRepo = require('../repositories/orders');
const usersRepo = require('../repositories/users');
const { categoryOf } = require('../domain/readingTypes');
const { dueStatus } = require('../domain/reportDue');
const { priceIn, shownPriceBasis } = require('./pricingService');
const { detailTermsIn } = require('./detailAccessService');
const {
  DEEP_INSIGHTS_TOBEPAID, detailAccessFromStatus, orderReference,
} = require('./reportFlowService');

const NO_DEEP_INSIGHTS = Object.freeze({
  ordered: false,
  paid: false,
  ready: false,
  pending: false,
  late: false,
  submitted: false,
  report: null,
  orderId: null,
  orderStatus: null,
  reference: null,
  reviewNote: null,
  canAskFollowUp: false,
  followUp: null,
});

/** The question and the published answer; the draft is never part of it. */
function followUpView(reading) {
  if (!reading.followup_question) return null;
  return {
    question: reading.followup_question,
    askedAt: reading.followup_asked_at,
    answer: reading.followup_answer || null,
    answeredAt: reading.followup_answered_at || null,
    late: !reading.followup_answer && dueStatus(reading.followup_asked_at, now()) === 'overdue',
  };
}

function deepInsightsView(order, reading) {
  if (!order) return { ...NO_DEEP_INSIGHTS };
  // A refunded order is finished: the customer starts over with a new one.
  if (order.status === 'refunded') {
    return { ...NO_DEEP_INSIGHTS, orderStatus: order.status, reference: orderReference(order.id) };
  }
  const paid = order.status === 'paid';
  const pending = paid && !reading.deep_insights_report;
  return {
    ordered: true,
    paid,
    ready: paid && !!reading.deep_insights_report,
    pending,
    late: pending && dueStatus(order.paid_at, now()) === 'overdue',
    submitted: order.status === DEEP_INSIGHTS_TOBEPAID,
    report: paid ? (reading.deep_insights_report || null) : null,
    reportDoc: paid ? (reading.deep_insights_report_doc || null) : null,
    orderId: !paid ? order.id : null,
    orderStatus: order.status,
    reference: orderReference(order.id),
    reviewNote: order.status === 'failed' ? (order.review_note || null) : null,
    canAskFollowUp: paid && !!reading.deep_insights_report && !reading.followup_question,
    followUp: paid ? followUpView(reading) : null,
  };
}

/**
 * The single "access summary" view the whole report pipeline UI is built
 * on: the free reports (simpleReport, and detailedReport once opened),
 * and where the Deep Insights order stands (ordered/paid/ready/pending),
 * plus the live price for each tier so the client never hardcodes money.
 */
async function buildReadingView(r, forUserId) {
  const category = categoryOf(r.type);
  const owned = !r.user_id || r.user_id === forUserId;
  const detailAccess = detailAccessFromStatus(r.status);
  const mine = !!r.user_id && r.user_id === forUserId;

  // What this viewer would pay: the owner's membership counts, nobody else's.
  const [order, basis, owner] = category ? await Promise.all([
    ordersRepo.findLatest(db, r.id, `deep_insights_${category}`),
    shownPriceBasis(mine ? forUserId : null),
    mine ? usersRepo.findById(db, forUserId) : null,
  ]) : [];
  let deepInsights = deepInsightsView(order, r);
  // Only the signed-in owner has something to ask about.
  if (!mine) deepInsights = { ...deepInsights, canAskFollowUp: false };

  const price = category ? priceIn(basis, `deep_insights_${category}`) : null;
  // The detailed report: free while the account is new, then its own price.
  const detail = category && mine ? detailTermsIn(basis, owner, category) : null;
  const pricing = price ? {
    detailCents: detail ? detail.price.cents : null,
    detailFree: detail ? detail.free : false,
    // Free for this account as soon as its email address is confirmed.
    detailNeedsEmail: detail ? detail.needsEmail : false,
    detailFreeUntil: detail ? detail.freeUntil : null,
    // How long a new account reads for free: what a visitor is told.
    detailFreeDays: basis.settings.detailFreeDays,
    deepInsightsCents: price.cents,
    listCents: price.baseCents,
    discountPercent: price.discountPercent,
    level: price.level,
  } : null;

  return {
    id: r.id, type: r.type, category, question: r.question, status: r.status,
    createdAt: r.created_at, owned, mine,
    shareKey: mine ? (r.share_key || null) : null,
    outcomeNote: mine ? (r.outcome_note || null) : null,
    outcomeAt: mine ? (r.outcome_at || null) : null,
    resultBasic: owned ? r.result_basic : null,
    drawProof: owned ? (r.draw_proof || null) : null,
    simpleReport: owned ? (r.simple_report || null) : null,
    simpleReportDoc: owned ? (r.simple_report_doc || null) : null,
    detailedUnlocked: detailAccess.accessible,
    detailedPaid: detailAccess.paid,
    detailedReport: (owned && detailAccess.accessible) ? r.detailed_report : null,
    detailedReportDoc: (owned && detailAccess.accessible) ? r.detailed_report_doc : null,
    deepInsights: owned ? deepInsights : { ...NO_DEEP_INSIGHTS },
    pricing,
  };
}

module.exports = { buildReadingView };

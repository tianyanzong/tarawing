'use strict';
const { db, id, now } = require('../db');
const ordersRepo = require('../repositories/orders');
const readingsRepo = require('../repositories/readings');
const { listUserReadings } = require('../repositories/lists');
const { categoryOf } = require('../data/categories');
const { SPREADS } = require('../data/spreads');
const { createShuffler } = require('../domain/shuffle');
const { HttpError } = require('../utils/http');
const { computeNatalChart, computeSynastryChart, computeTransitChart } = require('./astrologyService');
const { drawCards, drawSpread } = require('./cardService');
const { hasPaidDeepInsightsOrder } = require('./deepInsightsService');
const { resolvePriceCents } = require('./paymentService');
const { renderReportPdf, selectPdfTemplate } = require('./pdfService');
const { DETAIL_UNPAID, canGenerateDeepInsights, detailAccessFromStatus } = require('./reportFlowService');
const { notifyReportReady } = require('./reportNotificationService');
const { detailedReportBundleFor, generateSimpleReport } = require('./reportService');
const { buildReadingView } = require('./readingViewService');
const { shareableResult } = require('./shareService');
const { getSiteSettings } = require('./settingsService');

const notFound = () => new HttpError(404, 'Reading not found.');
const ASTROLOGY = {
  astrology_natal: computeNatalChart,
  astrology_transit: computeTransitChart,
  astrology_synastry: computeSynastryChart,
};

function computeResult(input, entropy) {
  const astrology = ASTROLOGY[input.type];
  if (astrology) {
    if (!input.birthDate) throw new HttpError(400, 'birthDate is required for a birth chart.');
    if (input.type === 'astrology_synastry' && !input.partner) {
      throw new HttpError(400, 'The second person\'s birth data is required.');
    }
    return astrology(input);
  }
  // Each spread's deck is fixed server-side, see cardService.SPREAD_DECK.
  if (Object.keys(SPREADS).includes(input.type)) return drawSpread(input.type, createShuffler({ entropy }));
  if (['tarot', 'playing_cards'].includes(input.type)) {
    // Single-card / free-form draw of the named deck (default 1 card).
    const cards = drawCards(input.type, 1, createShuffler({ entropy }));
    return { deck: input.type, cards: cards.map((card) => ({ position: 'Draw', card })) };
  }
  throw new HttpError(400, 'Unsupported reading type.');
}

/** Drawing is free and needs no account; `userId` is null for anonymous visitors. */
async function createReading({ entropy, ...input }, userId) {
  // The gesture digest seeds this draw only; it is deliberately not stored.
  const resultBasic = computeResult(input, entropy);
  const readingId = id('rd');
  const at = now();
  const question = input.question || null;
  await readingsRepo.insertReading(db, {
    id: readingId, userId, type: input.type, question, inputData: input, resultBasic, at,
  });
  return { id: readingId, type: input.type, question, resultBasic, createdAt: at };
}

/**
 * Fetch a reading the given user is allowed to act on — either they
 * already own it, or it was an anonymous draw (user_id IS NULL, allowed
 * since drawing never requires login) and this is the first authenticated
 * action on it, in which case we claim it for them right here. Without
 * this, an anonymous draw could never be upgraded to a report after
 * signing in, because a plain `WHERE user_id=$2` can never match NULL.
 */
async function claimReading(readingId, userId) {
  const reading = await readingsRepo.findOwnedOrAnonymous(db, readingId, userId);
  if (!reading) throw notFound();
  if (!reading.user_id) {
    await readingsRepo.assignOwner(db, readingId, userId, now());
    reading.user_id = userId;
  }
  return reading;
}

/** A reading this visitor may look at: anonymous ones, or their own. */
async function findVisibleReading(readingId, userId) {
  const reading = await readingsRepo.findById(db, readingId);
  if (!reading) throw notFound();
  if (reading.user_id && reading.user_id !== userId) {
    throw new HttpError(403, 'You do not have access to this reading.');
  }
  return reading;
}

async function listReadings(userId, { limit, cursor }) {
  const result = await listUserReadings(db, userId, limit, cursor);
  result.items = result.items.map((r) => ({ ...r, category: categoryOf(r.type) }));
  return result;
}

async function getReadingView(readingId, userId) {
  return buildReadingView(await findVisibleReading(readingId, userId), userId);
}

async function deleteReading(readingId, userId) {
  await claimReading(readingId, userId);
  await readingsRepo.deleteById(db, readingId);
}

/**
 * Free tier: a deterministic, non-AI summary. Open to anonymous visitors, but
 * only persisted (and the reading claimed) when the caller is signed in. An
 * anonymous call regenerates the same text, so "sign in, then generate again"
 * naturally saves it.
 */
async function getSimpleReport(readingId, userId) {
  const reading = await findVisibleReading(readingId, userId);
  if (reading.simple_report) return { simpleReport: reading.simple_report, saved: !!reading.user_id };
  const text = generateSimpleReport(reading);
  if (!userId) return { simpleReport: text, saved: false };
  await readingsRepo.saveSimpleReport(db, reading.id, text, userId, now());
  return { simpleReport: text, saved: true };
}

/** Opens the detailed report without payment, leaving it marked unpaid. */
async function skipDetailPayment(readingId, userId) {
  const reading = await claimReading(readingId, userId);
  const category = categoryOf(reading.type);
  if (!category) throw new HttpError(400, 'This reading type has no detailed report.');

  const at = now();
  const productCode = `detail_${category}`;
  if (!(await ordersRepo.findLatest(db, reading.id, productCode))) {
    const amountCents = await resolvePriceCents(db, category, 'detail');
    await ordersRepo.insertPending(db, {
      id: id('ord'), userId, readingId: reading.id, productCode, amountCents, at,
    });
  }

  let generatedReport = false;
  if (!['detail_tobepaid', 'detail_paid'].includes(reading.status)) {
    await readingsRepo.saveDetailedReport(db, reading.id, {
      status: DETAIL_UNPAID, ...detailedReportBundleFor(reading), at,
    });
    generatedReport = true;
  }

  const updated = await readingsRepo.findById(db, reading.id);
  if (generatedReport) await notifyReportReady(db, reading.id, userId, 'detail');
  return buildReadingView(updated, userId);
}

/** Checks access and resolves the template; `render()` produces the PDF stream. */
async function preparePdfExport(readingId, userId, tier) {
  const reading = await claimReading(readingId, userId);
  if (tier === 'deep_insights') {
    if (!canGenerateDeepInsights(reading.status)
      || !(await hasPaidDeepInsightsOrder(db, reading))
      || !reading.deep_insights_report) {
      throw new HttpError(402, 'A verified Deep Insights report is required before export.');
    }
  } else if (!detailAccessFromStatus(reading.status).accessible || !reading.detailed_report) {
    throw new HttpError(402, 'The detailed report is locked. Unlock it first.');
  }
  const settings = await getSiteSettings();
  const template = selectPdfTemplate(settings.pdfTemplates, tier);
  const filename = tier === 'deep_insights'
    ? `tarawing-deep-insights-${reading.type}-${reading.id}.pdf`
    : `tarawing-detailed-report-${reading.type}-${reading.id}.pdf`;
  return {
    filename,
    render: () => renderReportPdf(reading, categoryOf(reading.type), tier, template),
  };
}

async function shareReading(readingId, userId) {
  const reading = await claimReading(readingId, userId);
  const shareKey = reading.share_key || id('shr');
  await readingsRepo.setShareKey(db, reading.id, shareKey);
  return shareKey;
}

/**
 * Shared links only ever expose free content (the draw itself + the free
 * simple report) — paid tiers are never reachable via a share link.
 */
async function getSharedReading(shareKey) {
  const reading = await readingsRepo.findShared(db, shareKey);
  if (!reading) throw new HttpError(404, 'Shared reading not found.');
  return { ...reading, result_basic: shareableResult(reading.type, reading.result_basic) };
}

module.exports = {
  claimReading, createReading, deleteReading, getReadingView, getSharedReading,
  getSimpleReport, listReadings, preparePdfExport, shareReading, skipDetailPayment,
};

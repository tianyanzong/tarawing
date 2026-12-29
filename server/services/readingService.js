'use strict';
const { isDeepStrictEqual } = require('util');
const { db, id, now } = require('../db');
const ordersRepo = require('../repositories/orders');
const notificationsRepo = require('../repositories/notifications');
const readingsRepo = require('../repositories/readings');
const { listUserReadings } = require('../repositories/lists');
const { categoryOf, deckOf, isWrittenByPerson } = require('../domain/readingTypes');
const { crisisSupport } = require('../domain/safety/crisis');
const { SPREADS } = require('../data/spreads');
const { createShuffler } = require('../domain/shuffle');
const { drawProof } = require('../domain/shuffle/deal');
const { parseReport, renderReport } = require('../domain/reportDoc');
const { HttpError } = require('../utils/http');
const {
  computeNatalChart, computeSynastryChart, computeTransitChart,
} = require('./astrologyService');
const { relationshipChart, renderPdf, yearChart } = require('./computeService');
const { drawSingle, drawSpread } = require('./cardService');
const { hasPaidDeepInsightsOrder } = require('./deepInsightsService');
const { detailTerms } = require('./detailAccessService');
const { emailNotVerified } = require('./verifiedEmailService');
const { loadCardPictures, selectPdfTemplate } = require('./pdfService');
const { DETAIL_UNPAID, detailAccessFromStatus } = require('./reportFlowService');
const { detailedReportBundleFor, simpleReportBundle } = require('./reportService');
const { buildReadingView } = require('./readingViewService');
const { shareableResult } = require('./shareService');
const { getSiteSettings } = require('./settingsService');
const { closePaymentPages, refuseOpenPages } = require('./stripeCheckoutService');

const notFound = () => new HttpError(404, 'Reading not found.');

/** Stops anything being read into a question that asks for help instead. */
function refuseCrisis(question) {
  const support = crisisSupport(question);
  if (support) throw new HttpError(422, support, { code: 'SUPPORT' });
}
const ASTROLOGY = {
  astrology_natal: computeNatalChart,
  astrology_transit: computeTransitChart,
  astrology_synastry: computeSynastryChart,
  astrology_yearly: yearChart,
  astrology_relationship: relationshipChart,
};

async function computeResult(input, shuffler) {
  if (isWrittenByPerson(input.type)) {
    if (!input.question?.trim()) throw new HttpError(400, 'Write the question you want answered.');
    return { kind: 'personal' };
  }
  const astrology = ASTROLOGY[input.type];
  if (astrology) {
    if (!input.birthDate) throw new HttpError(400, 'birthDate is required for a birth chart.');
    if (['astrology_synastry', 'astrology_relationship'].includes(input.type) && !input.partner) {
      throw new HttpError(400, 'The second person\'s birth data is required.');
    }
    return astrology(input);
  }
  // Each spread's deck is fixed server-side, see cardService.SPREAD_DECK.
  if (Object.keys(SPREADS).includes(input.type)) return drawSpread(input.type, shuffler);
  if (['tarot', 'playing_cards'].includes(input.type)) {
    return drawSingle(input.type, shuffler);
  }
  throw new HttpError(400, 'Unsupported reading type.');
}

const created = (reading) => ({
  id: reading.id, type: reading.type, question: reading.question, resultBasic: reading.result_basic,
  drawProof: reading.draw_proof, createdAt: reading.created_at,
});

/** The reading an earlier request with this number stored: same person, same question, same cards. */
async function findRepeated(requestId, input, userId) {
  const reading = requestId ? await readingsRepo.findByRequest(db, requestId) : null;
  if (!reading) return null;
  const same = isDeepStrictEqual(reading.input_data, JSON.parse(JSON.stringify(input)));
  if (!same || (reading.user_id && reading.user_id !== userId)) {
    throw new HttpError(409, 'This draw was already used for another reading. Start a new one.');
  }
  return created(reading);
}

/** Drawing is free and needs no account; `userId` is null for anonymous visitors. */
async function createReading({ entropy, requestId = null, ...input }, userId) {
  // Nothing is drawn or stored for a question that asks for help.
  refuseCrisis(input.question);
  const repeated = await findRepeated(requestId, input, userId);
  if (repeated) return repeated;
  // The gesture digest seeds this draw only; it is deliberately not stored.
  const shuffler = deckOf(input.type) ? createShuffler({ entropy }) : null;
  const resultBasic = await computeResult(input, shuffler);
  // Shown only now that the cards are dealt; charts have nothing to prove.
  const proof = shuffler && drawProof(shuffler);
  const readingId = id('rd');
  const at = now();
  const question = input.question || null;
  const { rowCount } = await readingsRepo.insertReading(db, {
    id: readingId, userId, type: input.type, question, inputData: input, resultBasic, drawProof: proof, requestId, at,
  });
  // The same request, sent twice at once, was stored by the other one.
  if (!rowCount) return findRepeated(requestId, input, userId);
  return { id: readingId, type: input.type, question, resultBasic, drawProof: proof, createdAt: at };
}

/**
 * Fetch a reading the given user is allowed to act on — either they
 * already own it, or it was an anonymous draw (user_id IS NULL, allowed
 * since drawing never requires login) and this is the first authenticated
 * action on it, in which case we claim it for them right here. Without
 * this, an anonymous draw could never be upgraded to a report after
 * signing in, because a plain `WHERE user_id=$2` can never match NULL.
 * Comes without the reports; `claimWhole` has them.
 */
async function claimReading(readingId, userId) {
  const reading = await readingsRepo.findOwnedOrAnonymous(db, readingId, userId);
  if (!reading) throw notFound();
  if (!reading.user_id) {
    const { rowCount } = await readingsRepo.assignOwner(db, readingId, userId, now());
    // Taken since it was read: by another account, or by this one in a second request.
    if (!rowCount) return claimAgain(readingId, userId);
    reading.user_id = userId;
  }
  return reading;
}

async function claimAgain(readingId, userId) {
  const reading = await readingsRepo.findAccess(db, readingId);
  if (reading?.user_id !== userId) throw notFound();
  return reading;
}

async function claimWhole(readingId, userId) {
  await claimReading(readingId, userId);
  const reading = await readingsRepo.findById(db, readingId);
  // Deleted between the two.
  if (!reading) throw notFound();
  return reading;
}

/** A reading this visitor may look at: anonymous ones, or their own. */
async function findVisibleReading(readingId, userId, find = readingsRepo.findById) {
  const reading = await find(db, readingId);
  if (!reading) throw notFound();
  if (reading.user_id && reading.user_id !== userId) {
    throw new HttpError(403, 'You do not have access to this reading.');
  }
  return reading;
}

async function listReadings(userId, { limit, cursor }, search) {
  const result = await listUserReadings(db, userId, limit, cursor, search);
  result.items = result.items.map((r) => ({ ...r, category: categoryOf(r.type) }));
  return result;
}

async function getReadingView(readingId, userId) {
  return buildReadingView(await findVisibleReading(readingId, userId, readingsRepo.findForView), userId);
}

/** The owner's note on what came of a reading; an empty one removes it. */
async function saveOutcome(readingId, userId, note) {
  const text = note.trim() || null;
  refuseCrisis(text);
  await claimReading(readingId, userId);
  const at = text ? now() : null;
  await readingsRepo.saveOutcome(db, readingId, text, at);
  return { outcomeNote: text, outcomeAt: at };
}

/** Deleting must not lose a payment being checked or a report still owed. */
async function deleteReading(readingId, userId) {
  await claimReading(readingId, userId);
  await closePaymentPages(await ordersRepo.listUnpaidOfReading(db, readingId));
  // The row lock keeps a payment submitted meanwhile from slipping past the check.
  await db.tx(async (tx) => {
    if (!(await readingsRepo.lockById(tx, readingId))) throw notFound();
    for (const order of await ordersRepo.listUnfinished(tx, readingId)) {
      if (order.status !== 'paid') {
        throw new HttpError(409, 'A payment for this reading is being verified. You can delete it afterwards.');
      }
      if (order.product_code.startsWith('deep_insights_') && order.followup_pending) {
        throw new HttpError(409, 'Your follow-up question is still being answered. You can delete the reading once the answer arrives.');
      }
      if (order.product_code.startsWith('deep_insights_') && !order.delivered) {
        throw new HttpError(409, 'Your paid Deep Insights report is still being prepared. You can delete the reading once it arrives.');
      }
    }
    refuseOpenPages(await ordersRepo.cancelUnpaidOfReading(tx, readingId, now()));
    await readingsRepo.deleteById(tx, readingId);
    await notificationsRepo.clearLinks(tx, userId, `/readings/${readingId}`);
  });
}

/**
 * Free tier: a deterministic, non-AI summary. Open to anonymous visitors, but
 * only persisted (and the reading claimed) when the caller is signed in. An
 * anonymous call regenerates the same text, so "sign in, then generate again"
 * naturally saves it.
 */
async function getSimpleReport(readingId, userId) {
  const reading = await findVisibleReading(readingId, userId);
  const support = crisisSupport(reading.question);
  if (support) return { simpleReport: support, simpleReportDoc: null, saved: false };
  if (reading.simple_report) {
    return { simpleReport: reading.simple_report, simpleReportDoc: reading.simple_report_doc, saved: !!reading.user_id };
  }
  const report = simpleReportBundle(reading);
  const answer = { simpleReport: report.text, simpleReportDoc: report.doc };
  if (!userId) return { ...answer, saved: false };
  const { rowCount } = await readingsRepo.saveSimpleReport(db, reading.id, report, userId, now());
  return { ...answer, saved: rowCount > 0 };
}

/**
 * A visitor's look at the detailed report: its first section only. The rest is
 * not sent, so there is nothing to uncover in the page.
 */
async function getDetailPreview(readingId, userId) {
  const reading = await findVisibleReading(readingId, userId);
  if (!categoryOf(reading.type) || isWrittenByPerson(reading.type)) {
    throw new HttpError(400, 'This reading type has no detailed report.');
  }
  refuseCrisis(reading.question);
  const bundle = detailedReportBundleFor(reading);
  const doc = bundle.detailedReportDoc || parseReport(bundle.detailedReport);
  const sections = doc?.sections || [];
  const first = { version: 1, sections: sections.slice(0, 1) };
  return {
    preview: renderReport(first),
    previewDoc: first,
    hiddenSections: Math.max(0, sections.length - 1),
  };
}

/** Free while the account is new (or the price is 0); after that the report is bought. */
async function openDetail(readingId, userId) {
  const reading = await claimWhole(readingId, userId);
  if (!categoryOf(reading.type) || isWrittenByPerson(reading.type)) {
    throw new HttpError(400, 'This reading type has no detailed report.');
  }
  refuseCrisis(reading.question);

  if (!detailAccessFromStatus(reading.status).accessible || !reading.detailed_report) {
    const terms = detailAccessFromStatus(reading.status).accessible ? { free: true } : await detailTerms(userId, categoryOf(reading.type));
    if (terms.needsEmail) throw emailNotVerified('Confirm your email address to read detailed reports free.');
    if (!terms.free) {
      throw new HttpError(402, 'The free days for detailed reports are over. Buy this report to read it.', { code: 'PAYMENT_REQUIRED' });
    }
    await readingsRepo.saveDetailedReport(db, reading.id, {
      status: ['detail_tobepaid', 'detail_paid'].includes(reading.status) ? reading.status : DETAIL_UNPAID,
      ...detailedReportBundleFor(reading),
      freeBy: terms.freeBy,
      at: now(),
    });
  }
  return buildReadingView(await readingsRepo.findForView(db, reading.id), userId);
}

/** Checks access, then draws the PDF: `{ filename, pdf }`. */
async function exportPdf(readingId, userId, tier) {
  const reading = await claimWhole(readingId, userId);
  if (tier === 'deep_insights') {
    if (!(await hasPaidDeepInsightsOrder(db, reading)) || !reading.deep_insights_report) {
      throw new HttpError(402, 'A verified Deep Insights report is required before export.');
    }
  } else if (!detailAccessFromStatus(reading.status).accessible || !reading.detailed_report) {
    throw new HttpError(402, 'Open the detailed report before exporting it.');
  }
  const settings = await getSiteSettings();
  const template = selectPdfTemplate(settings.pdfTemplates, tier);
  const filename = tier === 'deep_insights'
    ? `tarawing-deep-insights-${reading.type}-${reading.id}.pdf`
    : `tarawing-detailed-report-${reading.type}-${reading.id}.pdf`;
  return { filename, pdf: await renderPdf({ reading, category: categoryOf(reading.type), tier, template }) };
}

async function shareReading(readingId, userId) {
  const reading = await claimReading(readingId, userId);
  if (isWrittenByPerson(reading.type)) throw new HttpError(400, 'A personal reading stays private and cannot be shared.');
  const shareKey = reading.share_key || id('shr');
  await readingsRepo.setShareKey(db, reading.id, shareKey);
  return shareKey;
}

async function unshareReading(readingId, userId) {
  await claimReading(readingId, userId);
  await readingsRepo.setShareKey(db, readingId, null);
}

/**
 * Shared links only ever expose free content (the draw itself + the free
 * simple report) — paid tiers are never reachable via a share link. The report
 * is written afresh because the owner's saved one quotes their question.
 */
async function getSharedReading(shareKey) {
  const reading = await readingsRepo.findShared(db, shareKey);
  if (!reading) throw new HttpError(404, 'Shared reading not found.');
  // From what may be shown: a chart's caveats can name the zone of the birthplace.
  const shown = shareableResult(reading.type, reading.result_basic);
  const report = simpleReportBundle({ ...reading, question: null, result_basic: shown });
  return {
    type: reading.type,
    created_at: reading.created_at,
    result_basic: shown,
    simple_report: report.text,
    simple_report_doc: report.doc,
  };
}

/**
 * What the picture beside a share link shows: the layout and its cards, never the
 * question. A birth chart has no cards, so its picture says only what it is.
 */
async function getSharedPicture(shareKey) {
  const reading = await readingsRepo.findShared(db, shareKey);
  if (!reading) throw new HttpError(404, 'Shared reading not found.');
  const cards = (await loadCardPictures(reading)).map(({ image, ...card }) => ({
    ...card, image: `data:image/jpeg;base64,${image.toString('base64')}`,
  }));
  return { type: reading.type, cards };
}

module.exports = {
  claimReading, createReading, deleteReading, getReadingView, getSharedPicture, getSharedReading,
  getDetailPreview, getSimpleReport, listReadings, openDetail, exportPdf, saveOutcome, shareReading, unshareReading,
};

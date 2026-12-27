'use strict';
// Deep Insights are written into a draft. Only an admin publishing it shows the
// text to the customer.
const crypto = require('crypto');
const { db, id, now } = require('../db');
const jobsRepo = require('../repositories/jobs');
const notificationsRepo = require('../repositories/notifications');
const ordersRepo = require('../repositories/orders');
const readingsRepo = require('../repositories/readings');
const { categoryOf, isWrittenByPerson } = require('../domain/readingTypes');
const { dueStatus, reportDueAt } = require('../domain/reportDue');
const { crisisSupport } = require('../domain/safety/crisis');
const { readReport } = require('../domain/reportDoc');
const { HttpError } = require('../utils/http');
const { logger } = require('../utils/logger');
// Called through the module, so a test can stand in for the providers.
const aiReading = require('./aiReading');
const { countAutomaticDraft, recordCall } = require('./aiUsageService');
const { recordAuditEvent } = require('./auditService');
const { enqueue } = require('./jobQueue');
const { FinalJobError } = require('./jobRunner');
const { buildDeepInsightsPrompt, reviewAiReport } = require('./deepInsightsPrompt');
const { getAiEndpoints, getAiMechanismSettings } = require('./aiSettingsService');
const { emailAdmin } = require('./paymentNoticeService');
const { notifyReportReady } = require('./reportNotificationService');
const { refuseWhileRefundOpen } = require('./refundRequestService');

async function hasPaidDeepInsightsOrder(database, reading) {
  const category = categoryOf(reading.type);
  if (!category) return false;
  return !!(await ordersRepo.findPaid(database, reading.id, `deep_insights_${category}`));
}

/**
 * Runs the configured AI providers on a prompt built now, so that rule changes
 * reach readings made before them. Throws when there is no usable text, or when a
 * draft nobody asked for by hand (not `manual`) is over the daily limit.
 */
async function generateWithAi(database, reading, { prompt = buildDeepInsightsPrompt, review = reviewAiReport, manual = false } = {}) {
  if (crisisSupport(reading.question)) {
    throw new FinalJobError('This question needs a person, not an automatic report. Write the reply by hand.');
  }
  if (!manual) await countAutomaticDraft(reading.user_id);
  const generated = await aiReading.generateAiReading(prompt(reading), {
    loadEndpoints: () => getAiEndpoints(database),
    review,
    recordCall,
  });
  if (!generated.ok) throw generated.final ? new FinalJobError(generated.error) : new Error(generated.error);
  return generated;
}

/** Records work that was given up, for Admin > Monitor and the overview. */
const recordAiFailure = (readingId, error) => recordAuditEvent(db, {
  eventType: 'ai.generation.error',
  message: error.message,
  level: 'error',
  target: readingId,
  metadata: { readingId },
}).catch((err) => logger.error('Could not persist AI error log', { err }));

// Asked for by an admin, a failure is shown at once; the second attempt is only for work a restart cut off.
const MANUAL_ATTEMPTS = 2;
const AUTOMATIC_ATTEMPTS = 3;
const RETRY_AFTER_MS = [60_000, 10 * 60_000];

/** What an admin's own text looked like when a new draft was asked for. */
const fingerprint = (text) => (text ? crypto.createHash('md5').update(text).digest('hex') : null);
const DRAFT_CHANGED = 'The draft was changed while the new one was being written, so it was kept.';

/** For a draft an admin asked for: any failure is the last. */
const orFinal = (manual) => (err) => { throw manual ? new FinalJobError(err.message) : err; };

const adminNotice = (database, subject, line) => emailAdmin(database, {
  subject, lines: [line], path: '/admin/deep-insights',
});

/**
 * What a paid Deep Insights order starts, inside the transaction that pays it: an
 * AI draft in the queue, or a notice to the admin who writes it.
 */
async function queueAfterPayment(tx, reading, userId) {
  const byHand = isWrittenByPerson(reading.type);
  await notificationsRepo.insertNotification(tx, {
    id: id('ntf'), userId, type: 'payment',
    message: byHand
      ? 'Your payment was verified. A reader is preparing your answer; it is ready within three days.'
      : 'Your payment was verified. Your Deep Insights report is being prepared; it is ready within three days.',
    at: now(),
  });
  if (byHand) {
    await adminNotice(tx, 'A personal reading is waiting for your answer', `Reading ${reading.id}.`);
  } else if ((await getAiMechanismSettings(tx)).autoGenerateOnPayment) {
    await enqueue(tx, {
      kind: 'deep_insights', dedupeKey: `deep_insights:auto:${reading.id}`, readingId: reading.id, maxAttempts: AUTOMATIC_ATTEMPTS,
    });
  } else {
    await adminNotice(tx, 'A Deep Insights report is waiting to be written', `Reading ${reading.id} (${reading.type}).`);
  }
}

const deepInsightsHandler = {
  keep: true,
  delaysMs: RETRY_AFTER_MS,
  async run({ manual, replaces }, job) {
    const reading = await readingsRepo.findById(db, job.reading_id);
    if (!reading || (!manual && (reading.deep_insights_report || reading.deep_insights_draft))) return;
    const generated = await generateWithAi(db, reading, { manual }).catch(orFinal(manual));
    const draft = readReport(generated.text);
    if (manual) {
      const { rowCount } = await readingsRepo.saveDraftIfUnchanged(db, reading.id, draft, replaces, now());
      if (!rowCount) throw new FinalJobError(DRAFT_CHANGED);
      return;
    }
    // An admin may have written one meanwhile.
    const { rowCount } = await readingsRepo.saveDraftIfMissing(db, reading.id, draft, now());
    if (rowCount) await adminNotice(db, 'A Deep Insights draft is ready to review', `Reading ${reading.id} (${reading.type}).`);
  },
  async giveUp(job, error) {
    if (error.message === DRAFT_CHANGED) return;
    await recordAiFailure(job.reading_id, error);
    // The order stays in the admin's queue.
    if (!job.payload.manual) {
      await adminNotice(db, 'Automatic Deep Insights failed', `Reading ${job.reading_id}: ${error.message}`);
    }
  },
};

/** What is owed. Only the report has a promised day, not the follow-up. */
async function listQueue(at = now()) {
  const rows = await ordersRepo.listAwaitingDeepInsights(db);
  return rows.map((row) => ({
    ...row,
    category: categoryOf(row.type),
    due_at: row.follow_up ? null : reportDueAt(row.paid_at),
    due_status: row.follow_up ? null : dueStatus(row.paid_at, at),
  }));
}

async function paidReading(readingId, message) {
  const reading = await readingsRepo.findById(db, readingId);
  if (!reading) throw new HttpError(404, 'Reading not found.');
  if (!(await hasPaidDeepInsightsOrder(db, reading))) throw new HttpError(402, message);
  return reading;
}

/** Starts a new draft and returns `{ id, status }`; `generationStatus` tells how it goes. */
async function generateForAdmin(readingId) {
  const reading = await paidReading(readingId, 'A verified Deep Insights payment is required before generation.');
  if (isWrittenByPerson(reading.type)) throw new HttpError(400, 'A personal reading is written by a person, not by AI.');
  return startManual(db, 'deep_insights', reading, reading.deep_insights_draft);
}

async function startManual(database, kind, reading, currentDraft) {
  const job = await enqueue(database, {
    kind,
    payload: { manual: true, replaces: fingerprint(currentDraft) },
    dedupeKey: `${kind}:manual:${reading.id}`,
    readingId: reading.id,
    maxAttempts: MANUAL_ATTEMPTS,
  });
  return { id: job.id, status: job.status };
}

/** How the writing goes; the drafts come with it once it is done. */
async function generationStatus(readingId, jobId) {
  const job = await jobsRepo.findForReading(db, jobId, readingId);
  if (!job) throw new HttpError(404, 'That AI draft is no longer known. Reload the page.');
  if (job.status !== 'done') return { status: job.status, error: job.status === 'failed' ? job.last_error : null };
  const reading = await readingsRepo.findById(db, readingId);
  return {
    status: 'done',
    error: null,
    deep_insights_draft: reading.deep_insights_draft,
    deep_insights_draft_doc: reading.deep_insights_draft_doc,
    followup_draft: reading.followup_draft,
  };
}

async function saveDraft(readingId, text) {
  const reading = await paidReading(readingId, 'A verified Deep Insights payment is required before saving a draft.');
  await readingsRepo.saveDeepInsightsDraft(db, reading.id, readReport(text), now());
}

/** Shows `text` to the customer. Only the first publication announces it. */
async function publishReport(readingId, text, admin) {
  const reading = await paidReading(readingId, 'A verified Deep Insights payment is required before saving the report.');
  if (!reading.deep_insights_report) await refuseWhileRefundOpen({ readingId: reading.id });
  await readingsRepo.saveDeepInsights(db, reading.id, readReport(text), now());
  await recordAuditEvent(db, {
    eventType: 'report.publish', message: 'Published a Deep Insights report.', admin, target: reading.id,
  });
  if (!reading.deep_insights_report) {
    await notifyReportReady(db, reading.id, reading.user_id, 'deep_insights');
  }
}

module.exports = {
  AUTOMATIC_ATTEMPTS, DRAFT_CHANGED, RETRY_AFTER_MS, deepInsightsHandler, generateForAdmin, generateWithAi, generationStatus,
  hasPaidDeepInsightsOrder, listQueue, orFinal, paidReading, publishReport, queueAfterPayment, recordAiFailure, saveDraft, startManual,
};

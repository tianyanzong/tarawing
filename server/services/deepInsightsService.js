'use strict';
// Deep Insights are written into a draft. Only an admin publishing it shows the
// text to the customer.
const { db, id, now } = require('../db');
const notificationsRepo = require('../repositories/notifications');
const ordersRepo = require('../repositories/orders');
const readingsRepo = require('../repositories/readings');
const { categoryOf, isWrittenByPerson } = require('../data/categories');
const { crisisSupport } = require('../domain/safety/crisis');
const { readReport } = require('../domain/reportDoc');
const { HttpError } = require('../utils/http');
const { logger } = require('../utils/logger');
const { generateAiReading } = require('./aiReading');
const { recordAuditEvent } = require('./auditService');
const { buildDeepInsightsPrompt, reviewAiReport } = require('./deepInsightsPrompt');
const { getAiEndpoints, getAiMechanismSettings } = require('./paymentService');
const { emailAdmin, inBackground } = require('./paymentNoticeService');
const { notifyReportReady } = require('./reportNotificationService');

async function hasPaidDeepInsightsOrder(database, reading) {
  const category = categoryOf(reading.type);
  if (!category) return false;
  return !!(await ordersRepo.findPaid(database, reading.id, `deep_insights_${category}`));
}

/**
 * Runs the configured AI providers on a prompt built now, so that rule changes
 * reach readings made before them. Failures are recorded for Admin > Monitor.
 */
async function generateWithAi(database, reading, { prompt = buildDeepInsightsPrompt, review = reviewAiReport } = {}) {
  const generated = crisisSupport(reading.question)
    ? { ok: false, error: 'This question needs a person, not an automatic report. Write the reply by hand.' }
    : await generateAiReading(prompt(reading), {
      loadEndpoints: () => getAiEndpoints(database),
      review,
    });
  if (!generated.ok) {
    await recordAuditEvent(database, {
      eventType: 'ai.generation.error',
      message: generated.error,
      level: 'error',
      target: reading.id,
      metadata: { readingId: reading.id },
    }).catch((err) => logger.error('Could not persist AI error log', { err }));
  }
  return generated;
}

const adminNotice = (database, subject, line) => inBackground(emailAdmin(database, {
  subject, lines: [line], path: '/admin/deep-insights',
}));

/** After a verified payment: draft now, or leave the order in the admin queue. */
async function finishDeepInsightsPayment(order, userId, database = db) {
  const reading = await readingsRepo.findById(database, order.reading_id);
  if (!reading) return { status: 'missing_reading' };
  const ai = await getAiMechanismSettings(database);
  await notificationsRepo.insertNotification(database, {
    id: id('ntf'), userId, type: 'payment',
    message: isWrittenByPerson(reading.type)
      ? 'Your payment was verified. A reader is preparing your answer.'
      : 'Your payment was verified. Your Deep Insights report is being prepared.',
    at: now(),
  });

  if (isWrittenByPerson(reading.type)) {
    adminNotice(database, 'A personal reading is waiting for your answer', `Reading ${reading.id}.`);
    return { status: 'queued' };
  }

  if (!ai.autoGenerateOnPayment) {
    adminNotice(database, 'A Deep Insights report is waiting to be written', `Reading ${reading.id} (${reading.type}).`);
    return { status: 'queued' };
  }

  const generated = await generateWithAi(database, reading);
  if (!generated.ok) {
    logger.error('Auto Deep Insights generation failed after verified payment', {
      readingId: order.reading_id,
      error: generated.error,
    });
    adminNotice(database, 'Automatic Deep Insights failed', `Reading ${reading.id}: ${generated.error}`);
    return { status: 'queued', error: generated.error };
  }

  // Generation runs in the background, so an admin may have written one meanwhile.
  const saved = await readingsRepo.saveDraftIfMissing(database, order.reading_id, readReport(generated.text), now());
  if (!saved.rowCount) return { status: 'superseded' };
  adminNotice(database, 'A Deep Insights draft is ready to review', `Reading ${reading.id} (${reading.type}).`);
  return { status: 'draft', provider: generated.providerName };
}

async function listQueue() {
  const rows = await ordersRepo.listAwaitingDeepInsights(db);
  return rows.map((row) => ({ ...row, category: categoryOf(row.type) }));
}

async function paidReading(readingId, message) {
  const reading = await readingsRepo.findById(db, readingId);
  if (!reading) throw new HttpError(404, 'Reading not found.');
  if (!(await hasPaidDeepInsightsOrder(db, reading))) throw new HttpError(402, message);
  return reading;
}

async function generateForAdmin(readingId) {
  const reading = await paidReading(readingId, 'A verified Deep Insights payment is required before generation.');
  if (isWrittenByPerson(reading.type)) throw new HttpError(400, 'A personal reading is written by a person, not by AI.');
  const generated = await generateWithAi(db, reading);
  if (!generated.ok) throw new HttpError(502, generated.error);
  const draft = readReport(generated.text);
  await readingsRepo.saveDeepInsightsDraft(db, reading.id, draft, now());
  return draft;
}

async function saveDraft(readingId, text) {
  const reading = await paidReading(readingId, 'A verified Deep Insights payment is required before saving a draft.');
  await readingsRepo.saveDeepInsightsDraft(db, reading.id, readReport(text), now());
}

/** Shows `text` to the customer. Only the first publication announces it. */
async function publishReport(readingId, text, admin) {
  const reading = await paidReading(readingId, 'A verified Deep Insights payment is required before saving the report.');
  await readingsRepo.saveDeepInsights(db, reading.id, readReport(text), now());
  await recordAuditEvent(db, {
    eventType: 'report.publish', message: 'Published a Deep Insights report.', admin, target: reading.id,
  });
  if (!reading.deep_insights_report) {
    await notifyReportReady(db, reading.id, reading.user_id, 'deep_insights');
  }
}

module.exports = {
  finishDeepInsightsPayment, generateForAdmin, generateWithAi, hasPaidDeepInsightsOrder, listQueue,
  paidReading, publishReport, saveDraft,
};

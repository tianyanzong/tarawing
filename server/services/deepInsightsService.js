'use strict';
const { db, id, now } = require('../db');
const notificationsRepo = require('../repositories/notifications');
const ordersRepo = require('../repositories/orders');
const readingsRepo = require('../repositories/readings');
const { categoryOf } = require('../data/categories');
const { HttpError } = require('../utils/http');
const { logger } = require('../utils/logger');
const { generateAiReading } = require('./aiReading');
const { getAiEndpoints, getAiMechanismSettings } = require('./paymentService');
const { canGenerateDeepInsights } = require('./reportFlowService');
const { notifyReportReady } = require('./reportNotificationService');
const { buildDetailedAiPrompt } = require('./reportService');

async function hasPaidDeepInsightsOrder(database, reading) {
  const category = categoryOf(reading.type);
  if (!category) return false;
  return !!(await ordersRepo.findPaid(database, reading.id, `deep_insights_${category}`));
}

/** Runs the configured AI providers, backfilling the stored prompt first. */
async function generateWithAi(database, reading) {
  const basic = reading.result_basic;
  let aiPrompt = reading.ai_prompt;
  if (!aiPrompt && reading.detailed_report) {
    aiPrompt = buildDetailedAiPrompt(reading, reading.detailed_report);
    await readingsRepo.saveAiPromptIfMissing(database, reading.id, aiPrompt, now());
  }
  return generateAiReading(
    {
      type: reading.type,
      question: reading.question,
      cards: basic?.cards,
      chart: reading.type.startsWith('astrology_') ? basic : null,
      prompt: aiPrompt,
    },
    { loadEndpoints: () => getAiEndpoints(database) },
  );
}

/** After a verified payment: generate now, or leave the order in the admin queue. */
async function finishDeepInsightsPayment(order, userId, database = db) {
  const reading = await readingsRepo.findById(database, order.reading_id);
  if (!reading) return { status: 'missing_reading' };
  const ai = await getAiMechanismSettings(database);
  const notify = (message) => notificationsRepo.insertNotification(database, {
    id: id('ntf'), userId, type: 'payment', message, at: now(),
  });

  if (!ai.autoGenerateOnPayment) {
    await notify('Your payment was verified. Your Deep Insights report is queued for preparation.');
    return { status: 'queued' };
  }

  const generated = await generateWithAi(database, reading);
  if (!generated.ok) {
    logger.error('Auto Deep Insights generation failed after verified payment', {
      readingId: order.reading_id,
      error: generated.error,
    });
    await notify('Your payment was verified. Your Deep Insights report is being prepared and will be ready soon.');
    return { status: 'queued', error: generated.error };
  }

  // Generation runs in the background, so an admin may have written one meanwhile.
  const saved = await readingsRepo.saveDeepInsightsIfMissing(database, order.reading_id, generated.text, now());
  if (!saved.rowCount) return { status: 'superseded' };
  await notifyReportReady(database, order.reading_id, userId, 'deep_insights');
  return { status: 'ready', provider: generated.providerName };
}

async function listQueue() {
  const rows = await ordersRepo.listAwaitingDeepInsights(db);
  return rows.map((row) => ({ ...row, category: categoryOf(row.type) }));
}

async function assertPaidFor(reading, message) {
  if (!canGenerateDeepInsights(reading.status) || !(await hasPaidDeepInsightsOrder(db, reading))) {
    throw new HttpError(402, message);
  }
}

async function generateForAdmin(readingId) {
  const reading = await readingsRepo.findById(db, readingId);
  if (!reading) throw new HttpError(404, 'Reading not found.');
  await assertPaidFor(reading, 'A verified Deep Insights payment is required before generation.');
  const generated = await generateWithAi(db, reading);
  if (!generated.ok) throw new HttpError(502, generated.error);
  await readingsRepo.saveDeepInsights(db, reading.id, generated.text, now());
  await notifyReportReady(db, reading.id, reading.user_id, 'deep_insights');
  return generated.text;
}

async function saveManualReport(readingId, text) {
  const reading = await readingsRepo.findOwnerAndStatusById(db, readingId);
  if (!reading) throw new HttpError(404, 'Reading not found.');
  await assertPaidFor(reading, 'A verified Deep Insights payment is required before saving the report.');
  await readingsRepo.saveDeepInsights(db, reading.id, text, now());
  await notifyReportReady(db, reading.id, reading.user_id, 'deep_insights');
}

module.exports = {
  finishDeepInsightsPayment, generateForAdmin, hasPaidDeepInsightsOrder, listQueue, saveManualReport,
};

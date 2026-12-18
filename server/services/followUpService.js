// The one question a customer may ask about a published Deep Insights report.
// Like the report, the answer is shown only once an admin publishes it.
'use strict';
const { db, id, now } = require('../db');
const notificationsRepo = require('../repositories/notifications');
const readingsRepo = require('../repositories/readings');
const { isWrittenByPerson } = require('../data/categories');
const { crisisSupport } = require('../domain/safety/crisis');
const { HttpError } = require('../utils/http');
const { logger } = require('../utils/logger');
const { recordAuditEvent } = require('./auditService');
const { buildFollowUpPrompt, reviewAiAnswer } = require('./deepInsightsPrompt');
const { generateWithAi, hasPaidDeepInsightsOrder, paidReading } = require('./deepInsightsService');
const { getAiMechanismSettings } = require('./paymentService');
const { emailAdmin, emailCustomer, inBackground } = require('./paymentNoticeService');
const { buildReadingView } = require('./readingViewService');

const AI = { prompt: buildFollowUpPrompt, review: reviewAiAnswer };

/** Drafts when automatic drafting is on, then tells the admin it is waiting. */
async function prepareAnswer(database, reading) {
  let line = `Reading ${reading.id} (${reading.type}).`;
  const ai = await getAiMechanismSettings(database);
  if (ai.autoGenerateOnPayment && !isWrittenByPerson(reading.type)) {
    const generated = await generateWithAi(database, reading, AI);
    if (generated.ok) await readingsRepo.saveFollowUpDraftIfMissing(database, reading.id, generated.text, now());
    else line += ` No draft: ${generated.error}`;
  }
  await emailAdmin(database, {
    subject: 'A follow-up question is waiting for your answer', lines: [line], path: '/admin/deep-insights',
  });
}

async function askFollowUp(readingId, userId, question) {
  const reading = await readingsRepo.findById(db, readingId);
  if (!reading || reading.user_id !== userId) throw new HttpError(404, 'Reading not found.');
  // Refused before anything is stored, so the question is still there to use.
  const support = crisisSupport(question);
  if (support) throw new HttpError(422, support, { code: 'SUPPORT' });
  if (!(await hasPaidDeepInsightsOrder(db, reading))) {
    throw new HttpError(402, 'A verified Deep Insights report comes before a follow-up question.');
  }
  const saved = await readingsRepo.saveFollowUpQuestion(db, reading.id, question, now());
  if (!saved.rowCount) {
    throw new HttpError(409, reading.deep_insights_report
      ? 'The follow-up question for this reading has already been asked.'
      : 'You can ask once your report has arrived.');
  }
  const asked = await readingsRepo.findById(db, reading.id);
  prepareAnswer(db, asked).catch((err) => logger.error('Could not prepare a follow-up answer', { err, readingId }));
  return buildReadingView(asked, userId);
}

async function askedReading(readingId) {
  const reading = await paidReading(readingId, 'A verified Deep Insights payment is required to answer a follow-up.');
  if (!reading.followup_question) throw new HttpError(409, 'No follow-up question has been asked.');
  return reading;
}

async function generateAnswer(readingId) {
  const reading = await askedReading(readingId);
  if (isWrittenByPerson(reading.type)) throw new HttpError(400, 'A personal reading is written by a person, not by AI.');
  const generated = await generateWithAi(db, reading, AI);
  if (!generated.ok) throw new HttpError(502, generated.error);
  await readingsRepo.saveFollowUpDraft(db, reading.id, generated.text, now());
  return generated.text;
}

async function saveAnswerDraft(readingId, text) {
  const reading = await askedReading(readingId);
  await readingsRepo.saveFollowUpDraft(db, reading.id, text, now());
}

/** Shows the answer to the customer. Only the first publication announces it. */
async function publishAnswer(readingId, text, admin) {
  const reading = await askedReading(readingId);
  await readingsRepo.saveFollowUpAnswer(db, reading.id, text, now());
  await recordAuditEvent(db, {
    eventType: 'followup.publish', message: 'Published a follow-up answer.', admin, target: reading.id,
  });
  if (reading.followup_answer || !reading.user_id) return;
  await notificationsRepo.insertNotification(db, {
    id: id('ntf'), userId: reading.user_id, type: 'report',
    message: 'The answer to your follow-up question is ready.', at: now(),
  });
  inBackground(emailCustomer(db, reading.user_id, {
    subject: 'Your follow-up question has been answered',
    lines: ['The answer is under your Deep Insights report in your Tarawing account.'],
    path: `/readings/${reading.id}`,
  }));
}

module.exports = { askFollowUp, generateAnswer, publishAnswer, saveAnswerDraft };

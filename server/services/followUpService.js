// The one question a customer may ask about a published Deep Insights report.
// Like the report, the answer is shown only once an admin publishes it.
'use strict';
const { db, id, now } = require('../db');
const notificationsRepo = require('../repositories/notifications');
const readingsRepo = require('../repositories/readings');
const { isWrittenByPerson } = require('../domain/readingTypes');
const { crisisSupport } = require('../domain/safety/crisis');
const { HttpError } = require('../utils/http');
const { recordAuditEvent } = require('./auditService');
const { buildFollowUpPrompt, reviewAiAnswer } = require('./deepInsightsPrompt');
const {
  AUTOMATIC_ATTEMPTS, DRAFT_CHANGED, RETRY_AFTER_MS, generateWithAi, hasPaidDeepInsightsOrder, orFinal, paidReading,
  recordAiFailure, startManual,
} = require('./deepInsightsService');
const { enqueue } = require('./jobQueue');
const { FinalJobError } = require('./jobRunner');
const { getAiMechanismSettings } = require('./aiSettingsService');
const { emailAdmin, emailCustomer, inBackground } = require('./paymentNoticeService');
const { buildReadingView } = require('./readingViewService');

const AI = { prompt: buildFollowUpPrompt, review: reviewAiAnswer };

const adminNotice = (database, line) => emailAdmin(database, {
  subject: 'A follow-up question is waiting for your answer', lines: [line], path: '/admin/deep-insights',
});

/** Queues a draft when automatic drafting is on; the admin is told when it is there, or at once without one. */
async function prepareAnswer(tx, reading) {
  const ai = await getAiMechanismSettings(tx);
  if (ai.autoGenerateOnPayment && !isWrittenByPerson(reading.type)) {
    await enqueue(tx, {
      kind: 'follow_up', dedupeKey: `follow_up:auto:${reading.id}`, readingId: reading.id, maxAttempts: AUTOMATIC_ATTEMPTS,
    });
  } else await adminNotice(tx, `Reading ${reading.id} (${reading.type}).`);
}

const followUpHandler = {
  keep: true,
  delaysMs: RETRY_AFTER_MS,
  async run({ manual, replaces }, job) {
    const reading = await readingsRepo.findById(db, job.reading_id);
    if (!reading || (!manual && (reading.followup_answer || reading.followup_draft))) return;
    const { text } = await generateWithAi(db, reading, { ...AI, manual }).catch(orFinal(manual));
    if (manual) {
      const { rowCount } = await readingsRepo.saveFollowUpDraftIfUnchanged(db, reading.id, text, replaces, now());
      if (!rowCount) throw new FinalJobError(DRAFT_CHANGED);
      return;
    }
    const { rowCount } = await readingsRepo.saveFollowUpDraftIfMissing(db, reading.id, text, now());
    if (rowCount) await adminNotice(db, `Reading ${reading.id} (${reading.type}).`);
  },
  async giveUp(job, error) {
    if (error.message === DRAFT_CHANGED) return;
    await recordAiFailure(job.reading_id, error);
    if (!job.payload.manual) await adminNotice(db, `Reading ${job.reading_id}. No draft: ${error.message}`);
  },
};

async function askFollowUp(readingId, userId, question) {
  const reading = await readingsRepo.findById(db, readingId);
  if (!reading || reading.user_id !== userId) throw new HttpError(404, 'Reading not found.');
  // Refused before anything is stored, so the question is still there to use.
  const support = crisisSupport(question);
  if (support) throw new HttpError(422, support, { code: 'SUPPORT' });
  if (!(await hasPaidDeepInsightsOrder(db, reading))) {
    throw new HttpError(402, 'A verified Deep Insights report comes before a follow-up question.');
  }
  // Together: a question that is stored is always one somebody prepares.
  const saved = await db.tx(async (tx) => {
    const { rowCount } = await readingsRepo.saveFollowUpQuestion(tx, reading.id, question, now());
    if (rowCount) await prepareAnswer(tx, reading);
    return rowCount > 0;
  });
  if (!saved) {
    throw new HttpError(409, reading.deep_insights_report
      ? 'The follow-up question for this reading has already been asked.'
      : 'You can ask once your report has arrived.');
  }
  return buildReadingView(await readingsRepo.findForView(db, reading.id), userId);
}

async function askedReading(readingId) {
  const reading = await paidReading(readingId, 'A verified Deep Insights payment is required to answer a follow-up.');
  if (!reading.followup_question) throw new HttpError(409, 'No follow-up question has been asked.');
  return reading;
}

/** Starts a new draft; see `generationStatus`. */
async function generateAnswer(readingId) {
  const reading = await askedReading(readingId);
  if (isWrittenByPerson(reading.type)) throw new HttpError(400, 'A personal reading is written by a person, not by AI.');
  return startManual(db, 'follow_up', reading, reading.followup_draft);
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

module.exports = { askFollowUp, followUpHandler, generateAnswer, publishAnswer, saveAnswerDraft };

'use strict';
const { db, now } = require('../db');
const readingsRepo = require('../repositories/readings');
const { listAdminReadings } = require('../repositories/lists');
const { HttpError } = require('../utils/http');
const { buildDetailedAiPrompt } = require('./reportService');

const listReadingsForAdmin = (filters) => listAdminReadings(db, filters);
const saveNotes = (readingId, notes) => readingsRepo.saveAdminNotes(db, readingId, notes, now());

/** Reports created before prompts were stored get theirs filled in on first view. */
async function getReadingForAdmin(readingId) {
  const reading = await readingsRepo.findWithOwnerEmail(db, readingId);
  if (!reading) throw new HttpError(404, 'Reading not found.');
  if (reading.detailed_report && !reading.ai_prompt) {
    reading.ai_prompt = buildDetailedAiPrompt(reading, reading.detailed_report);
    await readingsRepo.saveAiPromptIfMissing(db, reading.id, reading.ai_prompt, now());
  }
  return reading;
}

module.exports = { getReadingForAdmin, listReadingsForAdmin, saveNotes };

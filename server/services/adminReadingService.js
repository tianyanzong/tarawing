'use strict';
const { db, now } = require('../db');
const { isWrittenByPerson } = require('../domain/readingTypes');
const readingsRepo = require('../repositories/readings');
const { listAdminReadings } = require('../repositories/lists');
const { HttpError } = require('../utils/http');
const { buildDetailedAiPrompt } = require('./reportService');

const listReadingsForAdmin = (filters) => listAdminReadings(db, filters);

async function saveNotes(readingId, notes) {
  const { rowCount } = await readingsRepo.saveAdminNotes(db, readingId, notes, now());
  if (!rowCount) throw new HttpError(404, 'Reading not found.');
}

/** The prompt shown is the one generation would send now. */
async function getReadingForAdmin(readingId) {
  const reading = await readingsRepo.findWithOwnerEmail(db, readingId);
  if (!reading) throw new HttpError(404, 'Reading not found.');
  // The customer's note on what came of it is not for staff.
  delete reading.outcome_note;
  delete reading.outcome_at;
  // Nor is the seed of the draw, which is shown to its owner.
  delete reading.draw_proof;
  reading.ai_prompt = isWrittenByPerson(reading.type) ? null : buildDetailedAiPrompt(reading);
  return reading;
}

module.exports = { getReadingForAdmin, listReadingsForAdmin, saveNotes };

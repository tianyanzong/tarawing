'use strict';
const { db, now } = require('../db');
const { isWrittenByPerson } = require('../data/categories');
const readingsRepo = require('../repositories/readings');
const { listAdminReadings } = require('../repositories/lists');
const { HttpError } = require('../utils/http');
const { buildDetailedAiPrompt } = require('./reportService');

const listReadingsForAdmin = (filters) => listAdminReadings(db, filters);
const saveNotes = (readingId, notes) => readingsRepo.saveAdminNotes(db, readingId, notes, now());

/** The prompt shown is the one generation would send now. */
async function getReadingForAdmin(readingId) {
  const reading = await readingsRepo.findWithOwnerEmail(db, readingId);
  if (!reading) throw new HttpError(404, 'Reading not found.');
  reading.ai_prompt = isWrittenByPerson(reading.type) ? null : buildDetailedAiPrompt(reading);
  return reading;
}

module.exports = { getReadingForAdmin, listReadingsForAdmin, saveNotes };

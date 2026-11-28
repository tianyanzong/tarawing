'use strict';
const { db, id, now } = require('../db');
const consultationsRepo = require('../repositories/consultations');

async function createConsultation({ name, contact, question }, userId) {
  const consultationId = id('cns');
  await consultationsRepo.insertConsultation(db, {
    id: consultationId, userId, name: name || null, contact: contact || null, question, at: now(),
  });
  return consultationId;
}

const listForUser = (userId) => consultationsRepo.listForUser(db, userId);
const listRecent = () => consultationsRepo.listRecent(db);
const reply = (consultationId, text) => consultationsRepo.saveReply(db, consultationId, text, now());

module.exports = { createConsultation, listForUser, listRecent, reply };

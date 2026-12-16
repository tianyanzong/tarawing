'use strict';
// A free written question to the site, answered by an admin. Closed until a
// super admin opens it; what was asked stays readable after it closes.
const { db, id, now } = require('../db');
const { crisisSupport } = require('../domain/safety/crisis');
const consultationsRepo = require('../repositories/consultations');
const notificationsRepo = require('../repositories/notifications');
const settingsRepo = require('../repositories/settings');
const { HttpError } = require('../utils/http');
const { recordAuditEvent } = require('./auditService');
const { emailAdmin, emailCustomer, inBackground } = require('./paymentNoticeService');

const isEnabled = async () => Boolean((await settingsRepo.getFeatures(db)).consultationsEnabled);
const getFeatures = async () => ({ consultationsEnabled: await isEnabled() });

async function setFeatures({ consultationsEnabled }, admin) {
  await settingsRepo.saveFeatures(db, { consultationsEnabled }, now());
  await recordAuditEvent(db, {
    eventType: 'consultations.toggle',
    message: `Consultations ${consultationsEnabled ? 'opened' : 'closed'}.`,
    admin,
    metadata: { consultationsEnabled },
  });
  return { consultationsEnabled };
}

async function createConsultation({ question }, user) {
  if (!(await isEnabled())) throw new HttpError(404, 'Consultations are not open at the moment.');
  // Someone asking for help gets it at once, and nothing is kept.
  const support = crisisSupport(question);
  if (support) throw new HttpError(422, support, { code: 'SUPPORT' });
  const consultationId = id('cns');
  await consultationsRepo.insertConsultation(db, {
    id: consultationId, userId: user.id, name: user.name, contact: user.email, question, at: now(),
  });
  inBackground(emailAdmin(db, {
    subject: 'New consultation question',
    lines: ['A customer has asked a consultation question.'],
    path: '/admin/consultations',
  }));
  return consultationId;
}

const listForUser = (userId) => consultationsRepo.listForUser(db, userId);
const listRecent = () => consultationsRepo.listRecent(db);

/** Saves the answer and tells the customer, once for each new wording. */
async function reply(consultationId, text, admin) {
  const consultation = await consultationsRepo.findById(db, consultationId);
  if (!consultation) throw new HttpError(404, 'Question not found.');
  await consultationsRepo.saveReply(db, consultationId, text, now());
  await recordAuditEvent(db, {
    eventType: 'consultations.reply', message: 'Consultation answered.', admin, target: consultationId,
  });
  if (!consultation.user_id || consultation.admin_reply === text) return;
  await notificationsRepo.insertNotification(db, {
    id: id('ntf'), userId: consultation.user_id, type: 'consultation.answered',
    message: 'Your question has been answered. Open "Questions" in your dashboard to read it.', at: now(),
  });
  inBackground(emailCustomer(db, consultation.user_id, {
    subject: 'Your question has been answered',
    lines: ['A reply to your question is waiting in your Tarawing account.'],
    path: '/dashboard',
  }));
}

module.exports = { createConsultation, getFeatures, listForUser, listRecent, reply, setFeatures };

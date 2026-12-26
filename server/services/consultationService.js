'use strict';
// A written question to the site, answered by an admin. Closed until a super
// admin opens it; what was asked stays readable after it closes. It is a paid
// product: an admin sees the question only once its order is paid (or free).
const { db, id, now } = require('../db');
const { crisisSupport } = require('../domain/safety/crisis');
const consultationsRepo = require('../repositories/consultations');
const ordersRepo = require('../repositories/orders');
const notificationsRepo = require('../repositories/notifications');
const settingsRepo = require('../repositories/settings');
const { HttpError } = require('../utils/http');
const { recordAuditEvent } = require('./auditService');
const { emailAdmin, emailCustomer, inBackground } = require('./paymentNoticeService');
const { priceFor } = require('./pricingService');
const { refuseWhileRefundOpen } = require('./refundRequestService');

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
  const price = await priceFor(user.id, 'consultation');
  const free = price.cents === 0;
  const consultationId = id('cns');
  const orderId = id('ord');
  const at = now();
  const status = free ? 'open' : 'awaiting_payment';
  // The question and its order are made together or not at all.
  await db.tx(async (tx) => {
    if (free) {
      await ordersRepo.insertFree(tx, {
        id: orderId, userId: user.id, productCode: 'consultation',
        listPriceCents: price.baseCents, discountPercent: price.discountPercent, at,
      });
    } else {
      await ordersRepo.insertPending(tx, {
        id: orderId, userId: user.id, productCode: 'consultation', amountCents: price.cents,
        listPriceCents: price.baseCents, discountPercent: price.discountPercent, at,
      });
    }
    await consultationsRepo.insertConsultation(tx, {
      id: consultationId, userId: user.id, name: user.name, contact: user.email, question, status, orderId, at,
    });
  });
  if (free) noticeToAdmin();
  return { id: consultationId, orderId, amountCents: price.cents, status };
}

const noticeToAdmin = () => inBackground(emailAdmin(db, {
  subject: 'New consultation question',
  lines: ['A customer has asked a consultation question.'],
  path: '/admin/consultations',
}));

/**
 * Called inside the transaction that marks a consultation order paid: the
 * question opens, once. Returns whether this call opened it.
 */
async function activateByOrder(tx, order) {
  const { rowCount } = await consultationsRepo.openByOrder(tx, order.id, now());
  if (!rowCount) return false;
  await notificationsRepo.insertNotification(tx, {
    id: id('ntf'), userId: order.user_id, type: 'payment',
    message: 'Your payment was verified. Your question is now with a reader.', at: now(),
  });
  return true;
}

const listForUser = (userId) => consultationsRepo.listForUser(db, userId);
const listRecent = () => consultationsRepo.listRecent(db);

/** Saves the answer and tells the customer, once for each new wording. */
async function reply(consultationId, text, admin) {
  const consultation = await consultationsRepo.findById(db, consultationId);
  if (!consultation) throw new HttpError(404, 'Question not found.');
  if (consultation.status === 'awaiting_payment') throw new HttpError(409, 'This question has not been paid for yet.');
  if (consultation.order_id && !consultation.admin_reply) await refuseWhileRefundOpen({ orderId: consultation.order_id });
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

module.exports = { activateByOrder, createConsultation, getFeatures, noticeToAdmin, listForUser, listRecent, reply, setFeatures };

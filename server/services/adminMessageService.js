'use strict';
// Messages an admin writes by hand, to one customer or to all of them, shown under the bell.
// No email is sent. What the site sends by itself goes through notificationService.
const { db, id, now } = require('../db');
const { listMessagePages, MESSAGE_PAGES } = require('../domain/messagePages');
const messagesRepo = require('../repositories/adminMessages');
const usersRepo = require('../repositories/users');
const { HttpError } = require('../utils/http');
const { recordAuditEvent } = require('./auditService');

/** Without the number of the request, which only tells a repeated one apart. */
function view(row) {
  const { request_id: _requestId, ...message } = row;
  return message;
}

async function listMessages() {
  const [rows, customers] = await Promise.all([messagesRepo.listNewest(db), messagesRepo.countReachable(db)]);
  return { messages: rows.map(view), customers, pages: listMessagePages() };
}

/** The message stored under this number, if it is the same one. */
async function repeated(requestId, wanted) {
  const stored = await messagesRepo.findByRequest(db, requestId);
  const same = stored && ['user_id', 'title', 'message', 'link'].every((field) => stored[field] === wanted[field]);
  if (!same) throw new HttpError(409, 'A different message was already sent from this form. Reload the page and look at the list.');
  return view(stored);
}

async function send(userId, { requestId, title, message, page }, admin) {
  const { link } = MESSAGE_PAGES[page];
  const messageId = id('msg');
  const isNew = await db.tx(async (tx) => {
    const { rowCount } = await messagesRepo.insertMessage(tx, {
      id: messageId, requestId, userId, title, message, link, sentBy: admin.username, at: now(),
    });
    if (!rowCount) return false;
    const recipients = await messagesRepo.deliver(tx, messageId);
    if (userId && !recipients) throw new HttpError(409, 'This account cannot sign in, so nobody would see the message.');
    await recordAuditEvent(tx, {
      eventType: 'message.send', admin, target: userId || messageId,
      message: userId ? 'Wrote a message to a customer.' : `Wrote a message to all ${recipients} customers.`,
      // What was written to one person is theirs, and the audit log outlives their account.
      metadata: { messageId, recipients, ...(!userId && { title, words: message, link }) },
    });
    return true;
  });
  return isNew ? view(await messagesRepo.findById(db, messageId)) : repeated(requestId, { user_id: userId, title, message, link });
}

function refuseUnlessSuper(admin) {
  if (!admin.isSuper) throw new HttpError(403, 'Only a super admin can write to all customers, or withdraw such a message.');
}

async function sendToAll(input, admin) {
  refuseUnlessSuper(admin);
  return send(null, input, admin);
}

async function sendToOne(userId, input, admin) {
  if (!await usersRepo.findContactById(db, userId)) throw new HttpError(404, 'User not found.');
  return send(userId, input, admin);
}

/** Takes it from under every bell, read or not. What was already read stays read. */
async function withdraw(messageId, admin) {
  const stored = await messagesRepo.findById(db, messageId);
  if (!stored) throw new HttpError(404, 'Message not found.');
  if (stored.audience === 'all') refuseUnlessSuper(admin);
  await db.tx(async (tx) => {
    const { rowCount } = await messagesRepo.markWithdrawn(tx, messageId, now());
    if (!rowCount) throw new HttpError(409, 'This message was already withdrawn.');
    await messagesRepo.removeDelivered(tx, messageId);
    await recordAuditEvent(tx, {
      eventType: 'message.withdraw', message: 'Withdrew a message.', admin, target: stored.user_id || messageId,
      metadata: { messageId, recipients: stored.recipients, read: stored.read_count },
    });
  });
  // Its notices are gone, and with them who had read it.
  return { ...view(await messagesRepo.findById(db, messageId)), read_count: stored.read_count };
}

module.exports = { listMessages, sendToAll, sendToOne, withdraw };

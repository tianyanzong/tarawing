'use strict';
// A payment a person has to look at. The audit event is what counts: the admin
// overview counts `payment.*.error`, so nothing is lost while email is off.
const { db } = require('../db');
const { recordAuditEvent } = require('./auditService');
const { emailAdmin, inBackground } = require('./paymentNoticeService');
const { orderReference } = require('./reportFlowService');

async function raisePaymentAlert(order, kind, { subject, message, metadata = {} }) {
  await recordAuditEvent(db, {
    eventType: `payment.${kind}.error`, message, level: 'error', target: order.id, metadata,
  });
  inBackground(emailAdmin(db, {
    subject: `${subject}: ${orderReference(order.id)}`, lines: [message], path: '/admin/orders',
  }));
}

module.exports = { raisePaymentAlert };

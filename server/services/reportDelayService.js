'use strict';
// Tells customers in the app that a paid report, or the answer to its follow-up question, is not
// there after the promised three days. Each once; the reading page says the same until it is published.
const { db, id, now } = require('../db');
const { dueLimits } = require('../domain/reportDue');
const { isWrittenByPerson } = require('../domain/readingTypes');
const notificationsRepo = require('../repositories/notifications');
const ordersRepo = require('../repositories/orders');
const { logger } = require('../utils/logger');
const { orderReference } = require('./reportFlowService');

function whatIsLate(order) {
  if (order.follow_up) return 'The answer to your follow-up question';
  return isWrittenByPerson(order.type) ? 'Your personal reading' : 'Your Deep Insights report';
}

const messageFor = (order) => `${whatIsLate(order)} (order ${orderReference(order.id)}) is taking longer than the three days we promised. `
  + 'We are sorry. We are still working on it and will tell you here when it is ready.';

async function tellOfLateReports(at = now()) {
  await db.tx(async (tx) => {
    const late = await ordersRepo.markLateReports(tx, { at, overdue: dueLimits(at).overdue });
    for (const order of late) {
      await notificationsRepo.insertNotification(tx, { id: id('ntf'), userId: order.user_id, type: 'report', message: messageFor(order), at });
    }
  });
}

async function tellQuietly() {
  try {
    await tellOfLateReports();
  } catch (err) {
    logger.error('Could not look for reports that are late', { err });
  }
}

module.exports = { tellOfLateReports, tellQuietly };

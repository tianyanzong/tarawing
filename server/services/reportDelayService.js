'use strict';
// Tells customers in the app that a paid report, or the answer to its follow-up question, is not
// there after the promised three days. Each once; the reading page says the same until it is published.
const { db, now } = require('../db');
const { dueLimits } = require('../domain/reportDue');
const { isWrittenByPerson } = require('../domain/readingTypes');
const ordersRepo = require('../repositories/orders');
const { logger } = require('../utils/logger');
const { orderReference } = require('./reportFlowService');
const { NOTICE_LINK, sendNotice } = require('./notificationService');

function whatIsLate(order) {
  if (order.follow_up) return 'The answer to your follow-up question';
  return isWrittenByPerson(order.type) ? 'Your personal reading' : 'Your Deep Insights report';
}

async function tellOfLateReports(at = now()) {
  await db.tx(async (tx) => {
    const late = await ordersRepo.markLateReports(tx, { at, overdue: dueLimits(at).overdue });
    for (const order of late) {
      await sendNotice(tx, 'report_late', {
        userId: order.user_id, link: NOTICE_LINK.deepInsights(order.reading_id), at,
        variables: { item: whatIsLate(order), order: orderReference(order.id) },
      });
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

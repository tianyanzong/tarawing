'use strict';
// The demo account and what it owns; local and test databases only.
const bcrypt = require('bcryptjs');
const { logger } = require('../../utils/logger');
const {
  DEMO_USER, DEMO_READINGS, DEMO_ORDERS, DEMO_NOTIFICATIONS, DEMO_CONSULTATIONS,
} = require('../demo-seed-data');
const { db, id, now } = require('../pool');

async function seedDemoData(database = db) {
  await database.run('DELETE FROM readings WHERE id=$1', ['demo_rd_lenormand_crossroad']);

  let user = await database.one('SELECT id FROM users WHERE email=$1', [DEMO_USER.email]);
  if (!user) {
    const hash = await bcrypt.hash(DEMO_USER.password, 10);
    user = { id: id('usr') };
    await database.run(
      `INSERT INTO users (id,name,email,password,role,email_verified_at,created_at,updated_at)
       VALUES ($1,$2,$3,$4,'normal',$5,$5,$5)`,
      [user.id, DEMO_USER.name, DEMO_USER.email, hash, now()]
    );
  } else {
    await database.run(
      'UPDATE users SET email_verified_at=COALESCE(email_verified_at,updated_at) WHERE id=$1',
      [user.id],
    );
  }

  for (const reading of DEMO_READINGS) {
    await database.run(
      `INSERT INTO readings
       (id,user_id,type,question,status,input_data,result_basic,simple_report,detailed_report,deep_insights_report,
        created_at,updated_at,simple_report_doc,detailed_report_doc,deep_insights_report_doc)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11,$12,$13,$14)
       ON CONFLICT (id) DO NOTHING`,
      [
        reading.id, user.id, reading.type, reading.question, reading.status,
        JSON.stringify(reading.inputData), JSON.stringify(reading.resultBasic),
        reading.simpleReport, reading.detailedReport, reading.deepInsightsReport, reading.createdAt,
        ...[reading.simpleReportDoc, reading.detailedReportDoc, reading.deepInsightsReportDoc]
          .map((doc) => (doc ? JSON.stringify(doc) : null)),
      ]
    );
  }

  for (const order of DEMO_ORDERS) {
    await database.run(
      `INSERT INTO orders
       (id,user_id,reading_id,product_code,amount_cents,currency,channel,status,paid_at,created_at,updated_at)
       VALUES ($1,$2,$3,$4,$5,'USD',$6,$7,$8,$9,$9)
       ON CONFLICT (id) DO NOTHING`,
      [
        order.id, user.id, order.readingId, order.productCode, order.amountCents,
        order.channel, order.status, order.paidAt, order.createdAt,
      ]
    );
  }

  for (const notice of DEMO_NOTIFICATIONS) {
    await database.run(
      `INSERT INTO notifications (id,user_id,type,message,is_read,created_at)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (id) DO NOTHING`,
      [notice.id, user.id, notice.type, notice.message, notice.isRead, notice.createdAt]
    );
  }

  for (const consultation of DEMO_CONSULTATIONS) {
    await database.run(
      `INSERT INTO consultations
       (id,user_id,name,contact,question,status,admin_reply,created_at,updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$8)
       ON CONFLICT (id) DO NOTHING`,
      [
        consultation.id, user.id, consultation.name, consultation.contact,
        consultation.question, consultation.status, consultation.adminReply, consultation.createdAt,
      ]
    );
  }

  logger.info('Demo data ensured', { email: DEMO_USER.email, password: DEMO_USER.password });
}

module.exports = { seedDemoData };

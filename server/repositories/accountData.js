'use strict';
// Everything kept under one account, for export and removal.

// Only what the customer is shown: no admin notes, prompts or unpublished drafts.
const listReadings = (database, userId) => database.all(
  `SELECT id,type,question,input_data,result_basic,draw_proof,simple_report,detailed_report,detail_opened_at,detail_free_by,
          deep_insights_report,
          followup_question,followup_asked_at,followup_answer,followup_answered_at,outcome_note,outcome_at,created_at
   FROM readings WHERE user_id=$1 ORDER BY created_at`,
  [userId],
);
const listOrders = (database, userId) => database.all(
  `SELECT id,reading_id,product_code,amount_cents,currency,promo_code,status,payment_method_name,
          payment_reference,created_at,submitted_at,paid_at
   FROM orders WHERE user_id=$1 ORDER BY created_at`,
  [userId],
);
const listConsultations = (database, userId) => database.all(
  'SELECT question,admin_reply,status,created_at FROM consultations WHERE user_id=$1 ORDER BY created_at',
  [userId],
);
// Level, source and dates only: no order or row identifiers.
const listMemberships = (database, userId) => database.all(
  'SELECT level,source,starts_at,ends_at,created_at FROM memberships WHERE user_id=$1 ORDER BY starts_at', [userId],
);
const listNotifications = (database, userId) => database.all(
  'SELECT type,title,message,created_at FROM notifications WHERE user_id=$1 ORDER BY created_at', [userId],
);
const listRefundRequests = (database, userId) => database.all(
  `SELECT order_id,status,reason,reply,created_at,decided_at FROM refund_requests
   WHERE user_id=$1 ORDER BY created_at`, [userId],
);
const listCoupons = (database, userId) => database.all(
  `SELECT code,name,percent_off,amount_off_cents,min_cents,products,starts_at,ends_at,status,created_at
   FROM promo_codes WHERE user_id=$1 ORDER BY created_at`, [userId],
);
// Whether this account was invited, and when friends joined: never who the other person is.
const listInvitations = (database, userId) => database.all(
  `SELECT CASE WHEN friend_id=$1 THEN 'invited' ELSE 'friend_joined' END AS kind,
          created_at, CASE WHEN inviter_id=$1 THEN status END AS reward
   FROM referrals WHERE friend_id=$1 OR inviter_id=$1 ORDER BY created_at`, [userId],
);
const lockReadings = (database, userId) => database.all(
  'SELECT id FROM readings WHERE user_id=$1 FOR UPDATE', [userId],
);
const listOrderStates = (database, userId) => database.all(
  `SELECT o.status, o.product_code,
     (r.deep_insights_report IS NOT NULL
       AND (r.followup_question IS NULL OR r.followup_answer IS NOT NULL)) AS delivered,
     (r.followup_question IS NOT NULL AND r.followup_answer IS NULL) AS followup_pending,
     (o.product_code='consultation' AND EXISTS (
       SELECT 1 FROM consultations c WHERE c.order_id=o.id AND c.status='open')) AS consultation_pending,
     EXISTS (SELECT 1 FROM refund_requests q WHERE q.order_id=o.id AND q.status='open') AS refund_requested
   FROM orders o LEFT JOIN readings r ON r.id=o.reading_id
   WHERE o.user_id=$1`,
  [userId],
);
const deleteConsultations = (database, userId) => database.run(
  'DELETE FROM consultations WHERE user_id=$1', [userId],
);

/** Removes all but the orders that record money. */
async function stripToPayments(database, userId) {
  await database.run("DELETE FROM orders WHERE user_id=$1 AND status NOT IN ('paid','refunded')", [userId]);
  await database.run('DELETE FROM refund_requests WHERE user_id=$1', [userId]);
  await database.run('DELETE FROM referrals WHERE friend_id=$1 OR inviter_id=$1', [userId]);
  // A coupon that a payment names stays for the books, ended and nobody's; the others go.
  await database.run(`DELETE FROM promo_codes p WHERE p.user_id=$1
    AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.promo_id=p.id)`, [userId]);
  await database.run("UPDATE promo_codes SET user_id=NULL, status='ended' WHERE user_id=$1", [userId]);
  await database.run('DELETE FROM readings WHERE user_id=$1', [userId]);
  await database.run('DELETE FROM memberships WHERE user_id=$1', [userId]);
  await database.run('DELETE FROM notifications WHERE user_id=$1', [userId]);
  await database.run('DELETE FROM admin_messages WHERE user_id=$1', [userId]);
  await database.run('DELETE FROM jobs WHERE user_id=$1', [userId]);
  await database.run('DELETE FROM stripe_customers WHERE user_id=$1', [userId]);
  await database.run('DELETE FROM auth_tokens WHERE user_id=$1', [userId]);
  await database.run('DELETE FROM user_sessions WHERE user_id=$1', [userId]);
}

const anonymise = (database, userId, passwordHash, at) => database.run(
  `UPDATE users SET name='Deleted account', email=$1, password=$2, email_verified_at=NULL,
     last_active=NULL, invite_code=NULL, stripe_customer_id=NULL, deleting_at=NULL, token_version=token_version+1, updated_at=$3
   WHERE id=$4`,
  [`deleted-${userId}@deleted.invalid`, passwordHash, at, userId],
);

module.exports = {
  anonymise, deleteConsultations, listConsultations, listCoupons, listInvitations, listMemberships, listNotifications, listOrderStates,
  listOrders, listReadings, listRefundRequests, lockReadings, stripToPayments,
};

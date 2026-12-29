'use strict';
const { MEMBERSHIP_TOBEPAID, SUBMITTED_SQL, TEST_PAYMENT_SQL } = require('../domain/orderStatus');

// A report is owed until it is published, and a follow-up until it is answered.
const DELIVERED = `(r.deep_insights_report IS NOT NULL
  AND (r.followup_question IS NULL OR r.followup_answer IS NOT NULL))`;
const AWAITING = `(r.deep_insights_report IS NULL
  OR (r.followup_question IS NOT NULL AND r.followup_answer IS NULL))`;
const HAS_DRAFT = `(CASE WHEN r.deep_insights_report IS NULL
  THEN r.deep_insights_draft IS NOT NULL ELSE r.followup_draft IS NOT NULL END)`;
const REFUND_OPEN = "EXISTS (SELECT 1 FROM refund_requests q WHERE q.order_id=o.id AND q.status='open')";
// Its three days run: paid, not delivered, and not held up by a refund decision.
const REPORT_DUE = `o.product_code LIKE 'deep_insights_%' AND o.status='paid'
  AND ${AWAITING} AND NOT ${REFUND_OPEN}`;
// The three days count from here: the payment for a report, the question for a follow-up.
const OWED_SINCE = '(CASE WHEN r.deep_insights_report IS NULL THEN o.paid_at ELSE r.followup_asked_at END)';
// What was said about the report does not count for the follow-up that came after it.
const REMINDED_AT = `(CASE WHEN o.report_reminded_at>=${OWED_SINCE} THEN o.report_reminded_at END)`;

const findById = (database, orderId) => database.one('SELECT * FROM orders WHERE id=$1', [orderId]);
const findActiveById = (database, orderId) => database.one(
  'SELECT * FROM orders WHERE id=$1 AND deleted=false', [orderId],
);
const findForUser = (database, orderId, userId) => database.one(
  'SELECT * FROM orders WHERE id=$1 AND user_id=$2', [orderId, userId],
);
/** The customer's own order as their list shows it, held until the transaction ends. */
const lockForUser = (database, orderId, userId) => database.one(
  'SELECT * FROM orders WHERE id=$1 AND user_id=$2 AND deleted=false FOR UPDATE', [orderId, userId],
);
const lockById = (database, orderId) => database.one('SELECT * FROM orders WHERE id=$1 FOR UPDATE', [orderId]);
const findLatest = (database, readingId, productCode) => database.one(
  `SELECT id,status,amount_cents,review_note,paid_at FROM orders
   WHERE reading_id=$1 AND product_code=$2
   ORDER BY created_at DESC LIMIT 1`,
  [readingId, productCode],
);
/** The newest order that can still be paid or is awaiting verification. */
const findOpen = (database, readingId, productCode) => database.one(
  `SELECT * FROM orders
   WHERE reading_id=$1 AND product_code=$2
     AND (status IN ('pending','failed') OR status IN ${SUBMITTED_SQL})
   ORDER BY created_at DESC LIMIT 1`,
  [readingId, productCode],
);
/** An unfinished order of the customer's for a product with no reading (a membership). */
const findOpenForUser = (database, userId, productCode) => database.one(
  `SELECT * FROM orders
   WHERE user_id=$1 AND product_code=$2 AND reading_id IS NULL AND deleted=false
     AND (status IN ('pending','failed') OR status IN ${SUBMITTED_SQL})
   ORDER BY created_at DESC LIMIT 1`,
  [userId, productCode],
);
const findPaid = (database, readingId, productCode) => database.one(
  `SELECT id FROM orders
   WHERE reading_id=$1 AND product_code=$2 AND status='paid'
   LIMIT 1`,
  [readingId, productCode],
);
/** Paid Deep Insights orders whose report has not been written yet. */
const listAwaitingDeepInsights = (database) => database.all(`
  SELECT o.id AS order_id, o.product_code, o.amount_cents, o.paid_at,
         r.id AS reading_id, r.type, r.question, r.created_at AS reading_created_at,
         ${HAS_DRAFT} AS has_draft, (r.deep_insights_report IS NOT NULL) AS follow_up, ${OWED_SINCE} AS owed_since,
         u.email AS user_email, ${REFUND_OPEN} AS refund_requested
  FROM orders o
  JOIN readings r ON r.id = o.reading_id
  JOIN users u ON u.id = o.user_id
  WHERE o.product_code LIKE 'deep_insights_%' AND o.status='paid' AND ${AWAITING}
  ORDER BY owed_since, o.id
`);

/** Held until the transaction ends, so that two looks at once tell of an order only once. */
/** Not told of yet, or overdue by now: whether that was said already is for `needsTelling`. */
const lockReportsToRemind = (database, { soon, overdue }) => database.all(
  `SELECT o.id AS order_id, ${OWED_SINCE} AS owed_since, ${REMINDED_AT} AS reminded_at,
          r.id AS reading_id, r.type, ${HAS_DRAFT} AS has_draft, (r.deep_insights_report IS NOT NULL) AS follow_up
   FROM orders o JOIN readings r ON r.id=o.reading_id
   WHERE ${REPORT_DUE} AND ${OWED_SINCE}<=$1 AND (${REMINDED_AT} IS NULL OR ${OWED_SINCE}<=$2)
   ORDER BY owed_since, o.id FOR UPDATE OF o`, [soon, overdue],
);
const markReportsReminded = (database, orderIds, at) => database.run(
  'UPDATE orders SET report_reminded_at=$1 WHERE id=ANY($2::text[])', [at, orderIds],
);

/**
 * Marks the reports and follow-up answers that are late by now and answers with them. Each once: of two that ask
 * together, the second finds them marked.
 */
const markLateReports = (database, { at, overdue }) => database.all(
  `UPDATE orders o SET late_told_at=$1 FROM readings r
   WHERE r.id=o.reading_id AND ${REPORT_DUE} AND ${OWED_SINCE}<=$2
     AND (o.late_told_at IS NULL OR o.late_told_at<${OWED_SINCE})
   RETURNING o.id, o.user_id, o.reading_id, r.type, (r.deep_insights_report IS NOT NULL) AS follow_up`, [at, overdue],
);

function insertPending(database, {
  id, userId, readingId = null, productCode, amountCents, listPriceCents = amountCents, discountPercent = 0, at,
}) {
  return database.run(
    `INSERT INTO orders (id,user_id,reading_id,product_code,amount_cents,list_price_cents,discount_percent,
       currency,status,created_at,updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'USD','pending',$8,$8)`,
    [id, userId, readingId, productCode, amountCents, listPriceCents, discountPercent, at],
  );
}

/** A product the customer's membership makes free: paid at once, for nothing. */
function insertFree(database, {
  id, userId, readingId = null, productCode, listPriceCents, discountPercent, at,
}) {
  return database.run(
    `INSERT INTO orders (id,user_id,reading_id,product_code,amount_cents,list_price_cents,discount_percent,
       currency,channel,status,paid_at,created_at,updated_at)
     VALUES ($1,$2,$3,$4,0,$5,$6,'USD','member:free','paid',$7,$7,$7)`,
    [id, userId, readingId, productCode, listPriceCents, discountPercent, at],
  );
}
/** An unpaid order that has become free: only one that nobody has submitted. */
const settleFree = (database, orderId, { listPriceCents, discountPercent, at }) => database.run(
  `UPDATE orders SET status='paid', amount_cents=0, list_price_cents=$1, discount_percent=$2,
     promo_id=NULL, promo_code=NULL, promo_held_until=NULL, channel='member:free', paid_at=$3, updated_at=$3
   WHERE id=$4 AND status IN ('pending','failed')`,
  [listPriceCents, discountPercent, at, orderId],
);

/*
 * The next three name the status they expect. Of requests that arrive together,
 * only the one that changes the row gets a `rowCount`. A submitted payment also names
 * the card page it knows of, so one opened meanwhile stops it.
 */
const markSubmitted = (database, orderId, { status, channel, methodName, reference, cardPage = null, at }) => database.run(
  `UPDATE orders SET status=$1, channel=$2, payment_method_name=$3, payment_reference=$4,
     submitted_at=$5, review_note=NULL, updated_at=$5
   WHERE id=$6 AND status IN ('pending','failed') AND stripe_session_id IS NOT DISTINCT FROM $7::text`,
  [status, channel, methodName, reference, at, orderId, cardPage],
);
/** An order nobody has paid yet follows the current price, with the discount code it has now (or none). */
const reprice = (database, orderId, {
  amountCents, listPriceCents, discountPercent, promoId = null, promoCode = null, promoHeldUntil = null,
}, at) => database.run(
  `UPDATE orders SET amount_cents=$1, list_price_cents=$2, discount_percent=$3, updated_at=$4,
     promo_id=$6, promo_code=$7, promo_held_until=$8
   WHERE id=$5 AND status IN ('pending','failed')`,
  [amountCents, listPriceCents, discountPercent, at, orderId, promoId, promoCode, promoHeldUntil],
);
/** Keeps the code of an unpaid order a while longer. `updated_at` stays: it names the payment page. */
const holdPromo = (database, orderId, until) => database.run(
  `UPDATE orders SET promo_held_until=GREATEST(promo_held_until,$1)
   WHERE id=$2 AND promo_id IS NOT NULL AND status IN ('pending','failed')`, [until, orderId],
);
/** Orders nobody has paid yet, of a reading or of an account. */
const listUnpaidOfReading = (database, readingId) => database.all(
  "SELECT * FROM orders WHERE reading_id=$1 AND status IN ('pending','failed')", [readingId],
);
const listUnpaidOfUser = (database, userId) => database.all(
  "SELECT * FROM orders WHERE user_id=$1 AND status IN ('pending','failed')", [userId],
);
/** Membership payments the customer submitted and nobody has checked yet. */
const listSubmittedMemberships = (database, userId) => database.all(
  'SELECT * FROM orders WHERE user_id=$1 AND status=$2 AND deleted=false', [userId, MEMBERSHIP_TOBEPAID],
);
const lockUnpaidOfUser = (database, userId) => database.all(
  "SELECT * FROM orders WHERE user_id=$1 AND status IN ('pending','failed') FOR UPDATE", [userId],
);
/** The unpaid orders of a reading that is being deleted can no longer be paid. Gives them as they are now. */
const cancelUnpaidOfReading = (database, readingId, at) => database.all(
  `UPDATE orders SET status='cancelled', updated_at=$1
   WHERE reading_id=$2 AND status IN ('pending','failed') RETURNING *`, [at, readingId],
);
/** Orders that a reading still owes something on, or is owed money for. */
const listUnfinished = (database, readingId) => database.all(
  `SELECT o.status, o.product_code, ${DELIVERED} AS delivered,
       (r.followup_question IS NOT NULL AND r.followup_answer IS NULL) AS followup_pending
   FROM orders o JOIN readings r ON r.id=o.reading_id
   WHERE o.reading_id=$1 AND (o.status IN ${SUBMITTED_SQL} OR o.status='paid')`,
  [readingId],
);
/**
 * An admin pays a submitted order; a verified card payment (`gateway`) pays one that is still pending.
 * With `amountCents` only an order that still costs that is paid.
 */
const markPaid = (database, orderId, at, { gateway = false, channel = null, amountCents = null } = {}) => database.run(
  `UPDATE orders SET status='paid', paid_at=$1, updated_at=$1, channel=COALESCE($3, channel)
   WHERE id=$2 AND (status IN ${SUBMITTED_SQL} OR ($4 AND status IN ('pending','failed')))
     AND ($5::int IS NULL OR amount_cents=$5)`,
  [at, orderId, channel, gateway, amountCents],
);

// Card payments. The session, intent, subscription and invoice are Stripe's ids.
const findByStripeSession = (database, sessionId) => database.one('SELECT * FROM orders WHERE stripe_session_id=$1', [sessionId]);
const findByStripeInvoice = (database, invoiceId) => database.one('SELECT * FROM orders WHERE stripe_invoice_id=$1', [invoiceId]);
const findByStripeIntent = (database, intentId) => database.one('SELECT * FROM orders WHERE stripe_payment_intent=$1 ORDER BY created_at LIMIT 1', [intentId]);
/** The order that started a subscription (its first one). */
const findByStripeSubscription = (database, subscriptionId) => database.one(
  'SELECT * FROM orders WHERE stripe_subscription_id=$1 ORDER BY created_at ASC LIMIT 1', [subscriptionId],
);
/** Names the page it replaces, so two requests together cannot leave two pages open. */
const setStripeSession = (database, orderId, { sessionId, replaces = null, livemode, at }) => database.run(
  `UPDATE orders SET stripe_session_id=$1, livemode=$2, channel='stripe', updated_at=$3
   WHERE id=$4 AND status IN ('pending','failed') AND stripe_session_id IS NOT DISTINCT FROM $5::text`,
  [sessionId, livemode, at, orderId, replaces],
);
/** Lets go of a page, so that Stripe closing it does not cancel the order. */
const clearStripeSession = (database, orderId, sessionId, at) => database.run(
  'UPDATE orders SET stripe_session_id=NULL, updated_at=$1 WHERE id=$2 AND stripe_session_id=$3', [at, orderId, sessionId],
);
/**
 * Ties a card payment to its order: an order takes one payment. `rowCount` is 0
 * when the order was paid another way or can no longer be paid; the ids of the
 * payment that came first are never replaced, because a refund needs them.
 */
const claimStripePayment = (database, orderId, { subscriptionId = null, paymentIntent = null }) => database.run(
  `UPDATE orders SET stripe_subscription_id=COALESCE(stripe_subscription_id, $1::text),
     stripe_payment_intent=COALESCE(stripe_payment_intent, $2::text)
   WHERE id=$3 AND (
     (stripe_subscription_id=$1::text
       AND (stripe_payment_intent IS NULL OR $2::text IS NULL OR stripe_payment_intent=$2::text))
     OR (stripe_payment_intent=$2::text AND (stripe_subscription_id IS NULL OR $1::text IS NULL))
     OR (stripe_subscription_id IS NULL AND stripe_payment_intent IS NULL
       AND (status IN ('pending','failed') OR status IN ${SUBMITTED_SQL})))`,
  [subscriptionId, paymentIntent, orderId],
);
/** A session that ran out unpaid: only an order nobody has paid. */
const cancelPending = (database, orderId, at) => database.run(
  "UPDATE orders SET status='cancelled', updated_at=$1 WHERE id=$2 AND status='pending'", [at, orderId],
);
/** A subscription's later period: an order born paid, for the invoice Stripe took money for. */
const insertRenewal = (database, {
  id, userId, productCode, amountCents, subscriptionId, invoiceId, paymentIntent, livemode, at,
}) => database.run(
  `INSERT INTO orders (id,user_id,product_code,amount_cents,list_price_cents,discount_percent,currency,channel,
     status,paid_at,created_at,updated_at,stripe_subscription_id,stripe_invoice_id,stripe_payment_intent,livemode)
   VALUES ($1,$2,$3,$4,$4,0,'USD','stripe','paid',$5,$5,$5,$6,$7,$8,$9)`,
  [id, userId, productCode, amountCents, at, subscriptionId, invoiceId, paymentIntent, livemode],
);
/** The customer can submit it again, so its code is kept until `holdUntil`. */
const markFailed = (database, orderId, reason, at, holdUntil) => database.run(
  `UPDATE orders SET status='failed', review_note=$1, updated_at=$2,
     promo_held_until=CASE WHEN promo_id IS NULL THEN NULL ELSE $4 END
   WHERE id=$3 AND status IN ${SUBMITTED_SQL}`,
  [reason, at, orderId, holdUntil],
);
/** Only a paid order changes, so `rowCount` tells whether this call refunded it. */
const markRefunded = (database, orderId, at) => database.run(
  'UPDATE orders SET status=\'refunded\', updated_at=$1 WHERE id=$2 AND status=\'paid\'', [at, orderId],
);
const softDelete = (database, orderId, at) => database.run(
  'UPDATE orders SET deleted=true, updated_at=$1 WHERE id=$2', [at, orderId],
);
const restore = (database, orderId, at) => database.run(
  'UPDATE orders SET deleted=false, updated_at=$1 WHERE id=$2', [at, orderId],
);
/** Orders that money has moved for, or may have. */
const countFinancial = (database, userId) => database.one(
  `SELECT COUNT(*)::int AS c FROM orders
   WHERE user_id=$1 AND (status IN ${SUBMITTED_SQL} OR status IN ('paid','refunded'))`,
  [userId],
);
/** Paid orders and what they came to (`_cents`): all of them, and since each of three times. Test payments are left out. */
const paidOverPeriods = (database, [day, week, month]) => database.one(
  `SELECT COUNT(*)::int AS total, COALESCE(SUM(amount_cents),0)::int AS total_cents,
     COUNT(*) FILTER (WHERE paid_at>=$1)::int AS day, COALESCE(SUM(amount_cents) FILTER (WHERE paid_at>=$1),0)::int AS day_cents,
     COUNT(*) FILTER (WHERE paid_at>=$2)::int AS week, COALESCE(SUM(amount_cents) FILTER (WHERE paid_at>=$2),0)::int AS week_cents,
     COUNT(*) FILTER (WHERE paid_at>=$3)::int AS month, COALESCE(SUM(amount_cents) FILTER (WHERE paid_at>=$3),0)::int AS month_cents
   FROM orders WHERE status='paid' AND NOT ${TEST_PAYMENT_SQL}`, [day, week, month],
);
/** Paid orders and what they came to, per UTC day of payment. */
const paidByDaySince = (database, sinceIso) => database.all(
  `SELECT SUBSTR(paid_at,1,10) AS day, COUNT(*)::int AS c, COALESCE(SUM(amount_cents),0)::int AS s
   FROM orders WHERE status='paid' AND NOT ${TEST_PAYMENT_SQL} AND paid_at>=$1 GROUP BY 1`, [sinceIso],
);
/** What is waiting on an admin right now; `due` holds the moments of `dueLimits`. */
const countWaiting = (database, due) => database.one(`
  SELECT
    (SELECT COUNT(*)::int FROM orders
      WHERE deleted=false AND status IN ${SUBMITTED_SQL}) AS awaiting_verification,
    (SELECT MIN(COALESCE(submitted_at, updated_at)) FROM orders
      WHERE deleted=false AND status IN ${SUBMITTED_SQL}) AS oldest_submitted_at,
    (SELECT COUNT(*)::int FROM orders o JOIN readings r ON r.id=o.reading_id
      WHERE o.product_code LIKE 'deep_insights_%' AND o.status='paid' AND ${AWAITING}) AS awaiting_report,
    (SELECT COUNT(*)::int FROM orders o JOIN readings r ON r.id=o.reading_id
      WHERE o.product_code LIKE 'deep_insights_%' AND o.status='paid' AND ${AWAITING}
        AND ${HAS_DRAFT}) AS drafts_to_review,
    (SELECT COUNT(*)::int FROM orders o JOIN readings r ON r.id=o.reading_id
      WHERE ${REPORT_DUE} AND ${OWED_SINCE}<=$1) AS reports_overdue,
    (SELECT COUNT(*)::int FROM orders o JOIN readings r ON r.id=o.reading_id
      WHERE ${REPORT_DUE} AND ${OWED_SINCE}>$1 AND ${OWED_SINCE}<=$2) AS reports_due_soon,
    (SELECT COUNT(*)::int FROM refund_requests WHERE status='open') AS refund_requests,
    (SELECT MIN(created_at) FROM refund_requests WHERE status='open') AS oldest_refund_request_at
`, [due.overdue, due.soon]);

module.exports = {
  countFinancial, countWaiting, findActiveById, findById, findForUser, findLatest, findOpen, findOpenForUser, findPaid,
  cancelPending, cancelUnpaidOfReading, claimStripePayment, clearStripeSession, findByStripeIntent, findByStripeInvoice, findByStripeSession, findByStripeSubscription, holdPromo,
  insertFree, insertPending, insertRenewal, setStripeSession, listAwaitingDeepInsights, listUnfinished,
  listSubmittedMemberships, listUnpaidOfReading, listUnpaidOfUser, lockById, lockForUser, lockReportsToRemind, lockUnpaidOfUser, markFailed, markLateReports, markPaid, markRefunded,
  markReportsReminded, markSubmitted, paidByDaySince, paidOverPeriods, reprice, restore, settleFree, softDelete,
};

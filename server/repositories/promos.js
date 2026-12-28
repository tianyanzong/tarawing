'use strict';
// Discount codes and coupons. A use is an order that names the code: paid, submitted, or
// unpaid while it still keeps the code. A cancelled or refunded order gives the use back.
const { SUBMITTED_SQL, TEST_PAYMENT_SQL } = require('../domain/orderStatus');

/** For SQL: this order (alias `o`) uses its code at the moment `$n`. */
const usesCodeAt = (n) => `(o.status='paid' OR o.status IN ${SUBMITTED_SQL}
  OR (o.status IN ('pending','failed') AND o.promo_held_until>$${n}))`;

const insert = (database, {
  id, batchId = id, code, kind, source = 'admin', name, channel = null, percentOff = null, amountOffCents = null, minCents = 0,
  products = null, userId = null, maxUses = null, oncePerUser = false, showAtCheckout = false, startsAt, endsAt, createdBy = null, at,
}) => database.run(
  `INSERT INTO promo_codes (id,batch_id,code,kind,source,name,channel,percent_off,amount_off_cents,min_cents,products,user_id,
     max_uses,once_per_user,show_at_checkout,starts_at,ends_at,created_by,created_at,updated_at)
   VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$19)`,
  [id, batchId, code, kind, source, name, channel, percentOff, amountOffCents, minCents, products ? JSON.stringify(products) : null,
    userId, maxUses, oncePerUser, showAtCheckout, startsAt, endsAt, createdBy, at],
);

const findById = (database, promoId) => database.one('SELECT * FROM promo_codes WHERE id=$1', [promoId]);
const findByCode = (database, code) => database.one('SELECT * FROM promo_codes WHERE code=$1', [code]);
/** Held until the transaction ends: whoever counts the uses next sees the order this one adds. */
const lock = (database, promoId) => database.one('SELECT * FROM promo_codes WHERE id=$1 FOR UPDATE', [promoId]);

/**
 * Uses of the codes by everybody (`live`) and by this customer (`mine`), `orderId` left out.
 * `movable` are the customer's own on orders not paid yet.
 */
const countUses = (database, promoIds, { userId, orderId, at }) => database.all(
  `SELECT o.promo_id, COUNT(*)::int AS live, COUNT(*) FILTER (WHERE o.user_id=$2)::int AS mine,
     COUNT(*) FILTER (WHERE o.user_id=$2 AND o.status IN ('pending','failed'))::int AS movable
   FROM orders o WHERE o.promo_id=ANY($1::text[]) AND o.id<>$3 AND ${usesCodeAt(4)} GROUP BY 1`,
  [promoIds, userId, orderId, at],
);
/** The customer's other unpaid orders that keep this code: it can be moved from them. */
const listHeldElsewhere = (database, promoId, { userId, orderId, at }) => database.all(
  `SELECT o.* FROM orders o WHERE o.promo_id=$1 AND o.user_id=$2 AND o.id<>$3
     AND o.status IN ('pending','failed') AND o.promo_held_until>$4 ORDER BY o.id`,
  [promoId, userId, orderId, at],
);
/** For SQL: an order of real money that is paid, or said to be; a refunded one does not count. */
const BOUGHT_SQL = `amount_cents>0 AND (status='paid' OR status IN ${SUBMITTED_SQL}) AND NOT ${TEST_PAYMENT_SQL}`;
/** Whether the customer has bought something before. */
const hasBought = (database, userId, exceptOrderId) => database.one(
  `SELECT EXISTS (SELECT 1 FROM orders WHERE user_id=$1 AND id<>$2 AND ${BOUGHT_SQL}) AS bought`,
  [userId, exceptOrderId],
);

/** Codes to show beside an order: the customer's own, and those shown to everybody. */
const listForCheckout = (database, userId, at) => database.all(
  `SELECT * FROM promo_codes WHERE status='active' AND starts_at<=$2 AND ends_at>$2
     AND (user_id=$1 OR (kind='site' AND show_at_checkout)) ORDER BY ends_at, id LIMIT 50`,
  [userId, at],
);
/** The first account to use a code meant for one person keeps it. */
const claim = (database, promoId, userId, at) => database.run(
  "UPDATE promo_codes SET user_id=$1, updated_at=$2 WHERE id=$3 AND kind='single' AND user_id IS NULL", [userId, at, promoId],
);
/** A customer's coupons, newest first, with the order that uses each. */
const listForUser = (database, userId, at) => database.all(
  `SELECT p.*, o.id AS order_id, o.status AS order_status, o.paid_at AS used_at
   FROM promo_codes p LEFT JOIN LATERAL (
     SELECT o.id, o.status, o.paid_at FROM orders o WHERE o.promo_id=p.id AND ${usesCodeAt(2)} ORDER BY o.updated_at DESC LIMIT 1
   ) o ON true
   WHERE p.user_id=$1 ORDER BY p.created_at DESC, p.id LIMIT 200`,
  [userId, at],
);
/** Ends one coupon of a customer; `rowCount` is 0 when there is none that can still be used. */
const endForUser = (database, promoId, userId, at) => database.run(
  "UPDATE promo_codes SET status='ended', updated_at=$1 WHERE id=$2 AND user_id=$3 AND status<>'ended'", [at, promoId, userId],
);

/**
 * Marks the coupons that end by `until`, can be used now and were given by `givenBy`, and answers
 * with them. Each once: of two that ask together, the second finds them marked.
 */
const markEnding = (database, { at, until, givenBy }) => database.all(
  `UPDATE promo_codes SET expiry_told_at=$1 WHERE expiry_told_at IS NULL AND id IN (
     SELECT p.id FROM promo_codes p
     WHERE p.user_id IS NOT NULL AND p.status='active' AND p.starts_at<=$1 AND p.ends_at>$1 AND p.ends_at<=$2
       AND p.created_at<=$3 AND p.expiry_told_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.promo_id=p.id AND ${usesCodeAt(1)})
       AND NOT (p.source='welcome' AND EXISTS (SELECT 1 FROM orders WHERE user_id=p.user_id AND ${BOUGHT_SQL}))
   ) RETURNING user_id, percent_off, amount_off_cents, ends_at`,
  [at, until, givenBy],
);

// What the promotions page works with: codes made together count as one promotion.
const listPromotions = (database, at) => database.all(
  `SELECT p.batch_id AS id, MIN(p.code) AS code, MIN(p.kind) AS kind, MIN(p.name) AS name, MIN(p.channel) AS channel,
     MIN(p.percent_off) AS percent_off, MIN(p.amount_off_cents) AS amount_off_cents, MIN(p.min_cents) AS min_cents,
     MIN(p.products::text)::jsonb AS products, MIN(p.max_uses) AS max_uses, BOOL_OR(p.once_per_user) AS once_per_user,
     BOOL_OR(p.show_at_checkout) AS show_at_checkout, MIN(p.starts_at) AS starts_at, MIN(p.ends_at) AS ends_at,
     MIN(p.status) AS status, MIN(p.created_at) AS created_at, COUNT(*)::int AS codes, COALESCE(SUM(u.uses),0)::int AS uses
   FROM promo_codes p LEFT JOIN (
     SELECT o.promo_id, COUNT(*) AS uses FROM orders o WHERE o.promo_id IS NOT NULL AND ${usesCodeAt(1)} GROUP BY 1
   ) u ON u.promo_id=p.id
   WHERE p.kind<>'personal' GROUP BY p.batch_id ORDER BY MIN(p.created_at) DESC, p.batch_id LIMIT 200`,
  [at],
);
const listCodes = (database, batchId, at) => database.all(
  `SELECT p.code, (p.user_id IS NOT NULL) AS claimed,
     EXISTS (SELECT 1 FROM orders o WHERE o.promo_id=p.id AND ${usesCodeAt(2)}) AS used
   FROM promo_codes p WHERE p.batch_id=$1 AND p.kind<>'personal' ORDER BY p.code`,
  [batchId, at],
);
/** Changes every code of a promotion that has not been ended; an ended one stays as it was. */
const changePromotion = (database, batchId, { name, channel, endsAt, showAtCheckout, status, at }) => database.run(
  `UPDATE promo_codes SET name=COALESCE($2,name), channel=CASE WHEN $3::boolean THEN $4 ELSE channel END,
     ends_at=COALESCE($5,ends_at), show_at_checkout=COALESCE($6,show_at_checkout) AND kind='site',
     status=COALESCE($7,status), updated_at=$8,
     expiry_told_at=CASE WHEN $5::text IS NULL THEN expiry_told_at END
   WHERE batch_id=$1 AND kind<>'personal' AND status<>'ended'`,
  [batchId, name ?? null, channel !== undefined, channel ?? null, endsAt ?? null, showAtCheckout ?? null, status ?? null, at],
);

/**
 * What each promotion brought in since a time: paid orders and their money, what was taken off, and
 * what was given back. Test payments are left out. Renewals carry no code, so only first payments count.
 */
const results = (database, sinceIso) => database.all(
  `SELECT p.source, p.channel, CASE WHEN p.kind='personal' THEN NULL ELSE p.batch_id END AS promotion_id,
     CASE WHEN p.kind='personal' THEN NULL ELSE MIN(p.name) END AS name,
     COUNT(*) FILTER (WHERE o.status='paid' AND o.amount_cents>0)::int AS paid_orders,
     COUNT(*) FILTER (WHERE o.status='paid' AND o.amount_cents=0)::int AS free_orders,
     COUNT(DISTINCT o.user_id) FILTER (WHERE o.status='paid')::int AS customers,
     COALESCE(SUM(o.amount_cents) FILTER (WHERE o.status='paid'),0)::int AS received_cents,
     COALESCE(SUM(COALESCE(o.list_price_cents,o.amount_cents)-o.amount_cents) FILTER (WHERE o.status='paid'),0)::int AS discount_cents,
     COUNT(*) FILTER (WHERE o.status='refunded')::int AS refunded_orders,
     COALESCE(SUM(o.amount_cents) FILTER (WHERE o.status='refunded'),0)::int AS refunded_cents
   FROM (SELECT * FROM orders WHERE promo_id IS NOT NULL AND paid_at>=$1 AND status IN ('paid','refunded') AND NOT ${TEST_PAYMENT_SQL}) o
   JOIN promo_codes p ON p.id=o.promo_id
   GROUP BY p.source, p.channel, 3, (p.kind='personal') ORDER BY received_cents DESC, paid_orders DESC`,
  [sinceIso],
);

/** Codes that ended long ago and that no payment names. */
const deleteEndedBefore = (database, before) => database.run(
  `DELETE FROM promo_codes p WHERE p.ends_at<$1
     AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.promo_id=p.id)`, [before],
);

module.exports = {
  changePromotion, claim, countUses, deleteEndedBefore, endForUser, findByCode, findById, hasBought, insert, listCodes,
  listForCheckout, listForUser, listHeldElsewhere, listPromotions, lock, markEnding, results,
};

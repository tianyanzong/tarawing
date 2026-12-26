'use strict';
// What customers asked about refunds. The order itself stays paid until it is refunded.

const insertRequest = (database, { id, orderId, userId, reason, hint, at }) => database.one(
  `INSERT INTO refund_requests (id,order_id,user_id,status,reason,hint_status,hint_reason,created_at)
   VALUES ($1,$2,$3,'open',$4,$5,$6,$7) RETURNING *`,
  [id, orderId, userId, reason, hint.status, hint.reason, at],
);
/** The request that counts for each order: a withdrawn one is as if it was never made. */
const listForOrders = (database, orderIds) => database.all(
  "SELECT * FROM refund_requests WHERE order_id=ANY($1::text[]) AND status<>'withdrawn'", [orderIds],
);
const findForOrder = async (database, orderId) => (await listForOrders(database, [orderId]))[0] || null;
/** An open request about the Deep Insights order of a reading. */
const findOpenForReading = (database, readingId) => database.one(
  `SELECT q.id FROM refund_requests q JOIN orders o ON o.id=q.order_id
   WHERE q.status='open' AND o.reading_id=$1 AND o.product_code LIKE 'deep\\_insights\\_%' LIMIT 1`, [readingId],
);

/** Ends an open request; of two decisions that arrive together only one gets a `rowCount`. */
const decide = (database, orderId, { status, reply = null, adminId = null, at }) => database.run(
  `UPDATE refund_requests SET status=$1, reply=$2, decided_by=$3, decided_at=$4
   WHERE order_id=$5 AND status='open'`, [status, reply, adminId, at, orderId],
);
const withdraw = (database, orderId, userId, at) => database.run(
  `UPDATE refund_requests SET status='withdrawn', decided_at=$1
   WHERE order_id=$2 AND user_id=$3 AND status='open'`, [at, orderId, userId],
);
/** A refund also settles a request that had been declined before. */
const approve = (database, orderId, adminId, at) => database.run(
  `UPDATE refund_requests SET status='approved', decided_by=$1, decided_at=$2
   WHERE order_id=$3 AND status IN ('open','declined')`, [adminId, at, orderId],
);
const deleteEndedBefore = (database, before) => database.run(
  "DELETE FROM refund_requests WHERE status<>'open' AND decided_at<$1", [before],
);

module.exports = {
  approve, decide, deleteEndedBefore, findForOrder, findOpenForReading, insertRequest, listForOrders, withdraw,
};

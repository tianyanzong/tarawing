'use strict';

function insertConsultation(database, { id, userId, name, contact, question, status = 'open', orderId = null, at }) {
  return database.run(
    `INSERT INTO consultations (id,user_id,name,contact,question,status,order_id,created_at,updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$8)`,
    [id, userId, name, contact, question, status, orderId, at],
  );
}

/** What the customer asked, with what it costs and where its payment stands. */
const listForUser = (database, userId) => database.all(
  `SELECT c.*, o.amount_cents, o.status AS order_status
   FROM consultations c LEFT JOIN orders o ON o.id=c.order_id
   WHERE c.user_id=$1 ORDER BY c.created_at DESC`,
  [userId],
);
/** Only questions an admin may answer: those still waiting for payment stay out. */
const listRecent = (database) => database.all(
  `SELECT c.*, u.name AS user_name, u.email AS user_email FROM consultations c
   LEFT JOIN users u ON u.id=c.user_id
   WHERE c.status<>'awaiting_payment' ORDER BY c.created_at DESC LIMIT 200`,
);
const findById = (database, consultationId) => database.one(
  'SELECT * FROM consultations WHERE id=$1', [consultationId],
);
const saveReply = (database, consultationId, reply, at) => database.run(
  "UPDATE consultations SET admin_reply=$1, status='answered', updated_at=$2 WHERE id=$3",
  [reply, at, consultationId],
);
/** The payment is verified: the question opens. `rowCount` is 1 only for the first call. */
const openByOrder = (database, orderId, at) => database.run(
  "UPDATE consultations SET status='open', updated_at=$1 WHERE order_id=$2 AND status='awaiting_payment'",
  [at, orderId],
);

/** Questions an admin has not answered yet, and how long the oldest has waited. */
const countOpen = (database) => database.one(
  "SELECT COUNT(*)::int AS c, MIN(created_at) AS oldest FROM consultations WHERE status='open'",
);

/** Open questions asked before a time: the ones that have waited too long. */
const countOpenBefore = (database, beforeIso) => database.one(
  "SELECT COUNT(*)::int AS c FROM consultations WHERE status='open' AND created_at<$1", [beforeIso],
);

module.exports = { countOpen, countOpenBefore, findById, insertConsultation, listForUser, listRecent, openByOrder, saveReply };

'use strict';
// Messages an admin wrote to one customer or to all of them. What each customer got is a row in `notifications`.

// Banned and removed accounts cannot sign in, so they would never see it.
const CAN_SIGN_IN = "u.role='normal' AND u.email NOT LIKE 'deleted-%@deleted.invalid'";
const VIEW = `SELECT m.id, m.request_id, m.audience, m.user_id, u.email AS user_email, m.title, m.message, m.link,
    m.sent_by, m.sent_at, m.recipients, m.withdrawn_at,
    (SELECT COUNT(*)::int FROM notifications n WHERE n.message_id=m.id AND n.is_read) AS read_count
  FROM admin_messages m LEFT JOIN users u ON u.id=m.user_id`;

/** No row when this number was used before; one being sent right now is waited for. */
const insertMessage = (database, { id, requestId, userId, title, message, link, sentBy, at }) => database.run(
  `INSERT INTO admin_messages (id,request_id,audience,user_id,title,message,link,sent_by,sent_at)
   VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (request_id) DO NOTHING`,
  [id, requestId, userId ? 'one' : 'all', userId, title, message, link, sentBy, at],
);
/** Puts it under the bell of its customer, or of everybody; answers with how many. */
async function deliver(database, messageId) {
  const { rowCount } = await database.run(
    `INSERT INTO notifications (id,user_id,type,title,message,link,created_at,message_id)
     SELECT 'ntf_' || md5(m.id || u.id), u.id, 'message', m.title, m.message, m.link, m.sent_at, m.id
     FROM admin_messages m JOIN users u ON (m.user_id IS NULL OR u.id=m.user_id)
     WHERE m.id=$1 AND ${CAN_SIGN_IN}`, [messageId],
  );
  await database.run('UPDATE admin_messages SET recipients=$1 WHERE id=$2', [rowCount, messageId]);
  return rowCount;
}

const findById = (database, id) => database.one(`${VIEW} WHERE m.id=$1`, [id]);
const findByRequest = (database, requestId) => database.one(`${VIEW} WHERE m.request_id=$1`, [requestId]);
const listNewest = (database) => database.all(`${VIEW} ORDER BY m.sent_at DESC, m.id DESC LIMIT 50`);
const countReachable = async (database) => (await database.one(`SELECT COUNT(*)::int AS c FROM users u WHERE ${CAN_SIGN_IN}`)).c;

/** Of two that arrive together only one gets a `rowCount`. */
const markWithdrawn = (database, id, at) => database.run(
  'UPDATE admin_messages SET withdrawn_at=$1 WHERE id=$2 AND withdrawn_at IS NULL', [at, id],
);
const removeDelivered = (database, id) => database.run('DELETE FROM notifications WHERE message_id=$1', [id]);
const deleteBefore = (database, before) => database.run('DELETE FROM admin_messages WHERE sent_at<$1', [before]);

module.exports = {
  countReachable, deleteBefore, deliver, findById, findByRequest, insertMessage, listNewest, markWithdrawn, removeDelivered,
};

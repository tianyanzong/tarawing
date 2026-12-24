'use strict';

function insertNotification(database, { id, userId, type, message, at }) {
  return database.run(
    `INSERT INTO notifications (id,user_id,type,message,created_at)
     VALUES ($1,$2,$3,$4,$5)`,
    [id, userId, type, message, at],
  );
}

const listForUser = (database, userId) => database.all(
  'SELECT * FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50', [userId],
);
const countUnread = (database, userId) => database.one(
  'SELECT COUNT(*)::int AS c FROM notifications WHERE user_id=$1 AND is_read=false', [userId],
);
const markRead = (database, notificationId, userId) => database.run(
  'UPDATE notifications SET is_read=true WHERE id=$1 AND user_id=$2', [notificationId, userId],
);

/** Read ones go sooner than those nobody has opened. */
const deleteBefore = (database, { read, any }) => database.run(
  'DELETE FROM notifications WHERE created_at<$1 OR (is_read AND created_at<$2)', [any, read],
);

module.exports = { countUnread, deleteBefore, insertNotification, listForUser, markRead };

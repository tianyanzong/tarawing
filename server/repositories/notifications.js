'use strict';

function insertNotification(database, { id, userId, type, title, message, link = null, at }) {
  return database.run(
    `INSERT INTO notifications (id,user_id,type,title,message,link,created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [id, userId, type, title, message, link, at],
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

const markAllRead = (database, userId, until) => database.run(
  'UPDATE notifications SET is_read=true WHERE user_id=$1 AND is_read=false AND created_at<=$2', [userId, until],
);
/** What these led to is gone; what they said stays. */
const clearLinks = (database, userId, address) => database.run(
  "UPDATE notifications SET link=NULL WHERE user_id=$1 AND split_part(link,'#',1)=$2", [userId, address],
);

/** Read ones go sooner than those nobody has opened. */
const deleteBefore = (database, { read, any }) => database.run(
  'DELETE FROM notifications WHERE created_at<$1 OR (is_read AND created_at<$2)', [any, read],
);

module.exports = { clearLinks, countUnread, deleteBefore, insertNotification, listForUser, markAllRead, markRead };

'use strict';
// Where customers are signed in: one row for each sign-in, named by its token (`sid`).

const insertSession = (database, { id, userId, version, device, at }) => database.run(
  `INSERT INTO user_sessions (id,user_id,token_version,device,created_at,last_seen_at)
   VALUES ($1,$2,$3,$4,$5,$5)`, [id, userId, version, device, at],
);
/** Those that still work: begun after `since`, and not ended by a new password or a sign-out everywhere. */
const listOpen = (database, userId, since) => database.all(
  `SELECT s.id, s.device, s.created_at, s.last_seen_at
   FROM user_sessions s JOIN users u ON u.id=s.user_id AND u.token_version=s.token_version
   WHERE s.user_id=$1 AND s.created_at>$2 ORDER BY s.last_seen_at DESC, s.id`, [userId, since],
);
const deleteSession = (database, sessionId, userId) => database.run(
  'DELETE FROM user_sessions WHERE id=$1 AND user_id=$2', [sessionId, userId],
);
const deleteBefore = (database, before) => database.run('DELETE FROM user_sessions WHERE created_at<$1', [before]);

module.exports = { deleteBefore, deleteSession, insertSession, listOpen };

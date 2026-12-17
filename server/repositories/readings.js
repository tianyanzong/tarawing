'use strict';

const findById = (database, readingId) => database.one('SELECT * FROM readings WHERE id=$1', [readingId]);
/** Holds the row until the transaction ends, serialising changes to paid access. */
const findByIdForUpdate = (database, readingId) => database.one(
  'SELECT * FROM readings WHERE id=$1 FOR UPDATE', [readingId],
);
const findOwnedOrAnonymous = (database, readingId, userId) => database.one(
  'SELECT * FROM readings WHERE id=$1 AND (user_id=$2 OR user_id IS NULL)', [readingId, userId],
);
const findStatusById = (database, readingId) => database.one(
  'SELECT id,status FROM readings WHERE id=$1', [readingId],
);
const findOwnerAndStatusById = (database, readingId) => database.one(
  'SELECT id,user_id,type,status FROM readings WHERE id=$1', [readingId],
);
const findWithOwnerEmail = (database, readingId) => database.one(
  `SELECT r.*,u.email AS user_email
   FROM readings r LEFT JOIN users u ON u.id=r.user_id
   WHERE r.id=$1`,
  [readingId],
);
/** Only the columns that are free to show through a share link. */
const findShared = (database, shareKey) => database.one(
  'SELECT type,result_basic,input_data,created_at FROM readings WHERE share_key=$1', [shareKey],
);

function insertReading(database, { id, userId, type, question, inputData, resultBasic, at }) {
  return database.run(
    `INSERT INTO readings (id,user_id,type,question,status,input_data,result_basic,created_at,updated_at)
     VALUES ($1,$2,$3,$4,'new',$5,$6,$7,$7)`,
    [id, userId, type, question, JSON.stringify(inputData), JSON.stringify(resultBasic), at],
  );
}

const findDaily = (database, userId, date) => database.one(
  "SELECT * FROM readings WHERE user_id=$1 AND input_data->>'dailyDate'=$2", [userId, date],
);
/** Writes nothing when that day's card exists, however many requests race. */
function insertDaily(database, { id, userId, type, question, inputData, resultBasic, at }) {
  return database.run(
    `INSERT INTO readings (id,user_id,type,question,status,input_data,result_basic,created_at,updated_at)
     VALUES ($1,$2,$3,$4,'new',$5,$6,$7,$7) ON CONFLICT DO NOTHING`,
    [id, userId, type, question, JSON.stringify(inputData), JSON.stringify(resultBasic), at],
  );
}
const saveOutcome = (database, readingId, note, at) => database.run(
  'UPDATE readings SET outcome_note=$1, outcome_at=$2 WHERE id=$3', [note, at, readingId],
);

const assignOwner = (database, readingId, userId, at) => database.run(
  'UPDATE readings SET user_id=$1, updated_at=$2 WHERE id=$3', [userId, at, readingId],
);
const deleteById = (database, readingId) => database.run('DELETE FROM readings WHERE id=$1', [readingId]);
/** Saves the free report and claims an anonymous reading for this user. */
const saveSimpleReport = (database, readingId, text, userId, at) => database.run(
  'UPDATE readings SET simple_report=$1, user_id=COALESCE(user_id,$2), updated_at=$3 WHERE id=$4',
  [text, userId, at, readingId],
);

/** Sets the report status; an existing detailed report or prompt is never overwritten. */
function saveDetailedReport(database, readingId, { status, detailedReport, aiPrompt, at }) {
  return database.run(
    `UPDATE readings
     SET status=$1, detailed_report=COALESCE(detailed_report,$2),
         ai_prompt=COALESCE(ai_prompt,$3), updated_at=$4
     WHERE id=$5`,
    [status, detailedReport, aiPrompt, at, readingId],
  );
}

const changeStatus = (database, readingId, { from, to, at }) => database.run(
  `UPDATE readings SET status=$1, updated_at=$2
   WHERE id=$3 AND status=$4`,
  [to, at, readingId, from],
);
/** Publishes the report to the customer; the draft has served its purpose. */
const saveDeepInsights = (database, readingId, text, at) => database.run(
  'UPDATE readings SET deep_insights_report=$1, deep_insights_draft=NULL, updated_at=$2 WHERE id=$3',
  [text, at, readingId],
);
const saveDeepInsightsDraft = (database, readingId, text, at) => database.run(
  'UPDATE readings SET deep_insights_draft=$1, updated_at=$2 WHERE id=$3', [text, at, readingId],
);
/** For automation: writes only where there is neither a report nor a draft. */
const saveDraftIfMissing = (database, readingId, text, at) => database.run(
  `UPDATE readings SET deep_insights_draft=$1, updated_at=$2
   WHERE id=$3 AND deep_insights_report IS NULL AND deep_insights_draft IS NULL`,
  [text, at, readingId],
);
const saveAdminNotes = (database, readingId, notes, at) => database.run(
  'UPDATE readings SET admin_notes=$1, updated_at=$2 WHERE id=$3', [notes, at, readingId],
);
const setShareKey = (database, readingId, shareKey) => database.run(
  'UPDATE readings SET share_key=$1 WHERE id=$2', [shareKey, readingId],
);
const deleteAnonymousBefore = (database, cutoff) => database.run(
  `DELETE FROM readings WHERE user_id IS NULL AND created_at < $1
     AND NOT EXISTS (SELECT 1 FROM orders WHERE orders.reading_id=readings.id)`,
  [cutoff],
);
const countAll = (database) => database.one('SELECT COUNT(*)::int AS c FROM readings');
const countByType = (database) => database.all(
  'SELECT type, COUNT(*)::int AS c FROM readings GROUP BY type ORDER BY c DESC',
);

module.exports = {
  assignOwner, changeStatus, countAll, countByType, deleteAnonymousBefore, deleteById, findById, findByIdForUpdate,
  findDaily, findOwnedOrAnonymous, findOwnerAndStatusById, findShared, findStatusById,
  findWithOwnerEmail, insertDaily, insertReading, saveAdminNotes, saveDeepInsights, saveDeepInsightsDraft,
  saveDetailedReport, saveDraftIfMissing, saveOutcome, saveSimpleReport, setShareKey,
};

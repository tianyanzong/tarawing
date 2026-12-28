'use strict';

// A reading carries up to four reports, each as text and as a document. Ask for the
// whole row only where they are used.
/** Whose it is and what it is: enough to decide what somebody may do with it. */
const ACCESS = 'id,user_id,type,question,status,share_key';
/** What the reports are written from, and a detailed one that exists already. */
const SOURCE = 'id,user_id,type,question,status,input_data,result_basic,detailed_report,detailed_report_doc';
/** What the owner's page shows: no drafts, staff notes or birth details. */
const VIEW = `id,user_id,type,question,status,share_key,created_at,result_basic,draw_proof,outcome_note,outcome_at,
  simple_report,simple_report_doc,detailed_report,detailed_report_doc,deep_insights_report,deep_insights_report_doc,
  followup_question,followup_asked_at,followup_answer,followup_answered_at`;

const json = (doc) => (doc ? JSON.stringify(doc) : null);

const findById = (database, readingId) => database.one('SELECT * FROM readings WHERE id=$1', [readingId]);
const findAccess = (database, readingId) => database.one(`SELECT ${ACCESS} FROM readings WHERE id=$1`, [readingId]);
const findForView = (database, readingId) => database.one(`SELECT ${VIEW} FROM readings WHERE id=$1`, [readingId]);
/** Holds the row until the transaction ends, serialising changes to paid access. */
const lockById = (database, readingId) => database.one(
  `SELECT ${ACCESS} FROM readings WHERE id=$1 FOR UPDATE`, [readingId],
);
/** The same lock, for writing the detailed report under it. */
const lockSource = (database, readingId) => database.one(
  `SELECT ${SOURCE} FROM readings WHERE id=$1 FOR UPDATE`, [readingId],
);
const findOwnedOrAnonymous = (database, readingId, userId) => database.one(
  `SELECT ${ACCESS} FROM readings WHERE id=$1 AND (user_id=$2 OR user_id IS NULL)`, [readingId, userId],
);
const findStatusById = (database, readingId) => database.one(
  'SELECT id,status FROM readings WHERE id=$1', [readingId],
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

const findByRequest = (database, requestId) => database.one('SELECT * FROM readings WHERE request_id=$1', [requestId]);
/** Writes nothing when this draw is already stored, however many requests race. */
function insertReading(database, { id, userId, type, question, inputData, resultBasic, drawProof = null, requestId = null, at }) {
  return database.run(
    `INSERT INTO readings (id,user_id,type,question,status,input_data,result_basic,request_id,draw_proof,created_at,updated_at)
     VALUES ($1,$2,$3,$4,'new',$5,$6,$8,$9,$7,$7) ON CONFLICT (request_id) WHERE request_id IS NOT NULL DO NOTHING`,
    [id, userId, type, question, JSON.stringify(inputData), JSON.stringify(resultBasic), at, requestId, json(drawProof)],
  );
}

const findDaily = (database, userId, date) => database.one(
  "SELECT * FROM readings WHERE user_id=$1 AND input_data->>'dailyDate'=$2", [userId, date],
);
/** Writes nothing when that day's card exists, however many requests race. */
function insertDaily(database, { id, userId, type, question, inputData, resultBasic, drawProof = null, at }) {
  return database.run(
    `INSERT INTO readings (id,user_id,type,question,status,input_data,result_basic,draw_proof,created_at,updated_at)
     VALUES ($1,$2,$3,$4,'new',$5,$6,$8,$7,$7) ON CONFLICT DO NOTHING`,
    [id, userId, type, question, JSON.stringify(inputData), JSON.stringify(resultBasic), at, json(drawProof)],
  );
}
const saveOutcome = (database, readingId, note, at) => database.run(
  'UPDATE readings SET outcome_note=$1, outcome_at=$2 WHERE id=$3', [note, at, readingId],
);

/** Only a reading nobody has: of two accounts asking together, one gets a `rowCount`. */
const assignOwner = (database, readingId, userId, at) => database.run(
  'UPDATE readings SET user_id=$1, updated_at=$2 WHERE id=$3 AND user_id IS NULL', [userId, at, readingId],
);
const deleteById = (database, readingId) => database.run('DELETE FROM readings WHERE id=$1', [readingId]);
/** Saves the free report and claims an anonymous reading for this user; writes nothing to somebody else's. */
const saveSimpleReport = (database, readingId, { text, doc }, userId, at) => database.run(
  'UPDATE readings SET simple_report=$1, simple_report_doc=$2, user_id=COALESCE(user_id,$3), updated_at=$4 WHERE id=$5 AND (user_id IS NULL OR user_id=$3)',
  [text, json(doc), userId, at, readingId],
);

/** Sets the report status; an existing detailed report is never overwritten. `freeBy` says why it was opened without paying. */
function saveDetailedReport(database, readingId, { status, detailedReport, detailedReportDoc, freeBy = null, at }) {
  return database.run(
    `UPDATE readings
     SET status=$1, detailed_report=COALESCE(detailed_report,$2),
         detailed_report_doc=COALESCE(detailed_report_doc,$3), updated_at=$4,
         detail_opened_at=COALESCE(detail_opened_at,$6), detail_free_by=COALESCE(detail_free_by,$7)
     WHERE id=$5`,
    [status, detailedReport, json(detailedReportDoc), at, readingId, freeBy ? at : null, freeBy],
  );
}

const changeStatus = (database, readingId, { from, to, at }) => database.run(
  `UPDATE readings SET status=$1, updated_at=$2
   WHERE id=$3 AND status=$4`,
  [to, at, readingId, from],
);
/** Publishes the report to the customer; the draft has served its purpose. */
const saveDeepInsights = (database, readingId, { text, doc }, at) => database.run(
  `UPDATE readings SET deep_insights_report=$1, deep_insights_report_doc=$2,
     deep_insights_draft=NULL, deep_insights_draft_doc=NULL, updated_at=$3 WHERE id=$4`,
  [text, json(doc), at, readingId],
);
const saveDeepInsightsDraft = (database, readingId, { text, doc }, at) => database.run(
  'UPDATE readings SET deep_insights_draft=$1, deep_insights_draft_doc=$2, updated_at=$3 WHERE id=$4',
  [text, json(doc), at, readingId],
);
/** For automation: writes only where there is neither a report nor a draft. */
const saveDraftIfMissing = (database, readingId, { text, doc }, at) => database.run(
  `UPDATE readings SET deep_insights_draft=$1, deep_insights_draft_doc=$2, updated_at=$3
   WHERE id=$4 AND deep_insights_report IS NULL AND deep_insights_draft IS NULL`,
  [text, json(doc), at, readingId],
);
/** Writes only while the draft is the one the admin saw: `replaces` is its MD5, or null for none. */
const saveDraftIfUnchanged = (database, readingId, { text, doc }, replaces, at) => database.run(
  `UPDATE readings SET deep_insights_draft=$1, deep_insights_draft_doc=$2, updated_at=$3
   WHERE id=$4 AND md5(NULLIF(deep_insights_draft,'')) IS NOT DISTINCT FROM $5`,
  [text, json(doc), at, readingId, replaces],
);
/** Changes a row only for a published report nobody has asked about yet. */
const saveFollowUpQuestion = (database, readingId, question, at) => database.run(
  `UPDATE readings SET followup_question=$1, followup_asked_at=$2, updated_at=$2
   WHERE id=$3 AND followup_question IS NULL AND deep_insights_report IS NOT NULL`,
  [question, at, readingId],
);
const saveFollowUpDraft = (database, readingId, text, at) => database.run(
  'UPDATE readings SET followup_draft=$1, updated_at=$2 WHERE id=$3', [text, at, readingId],
);
/** For automation: writes only where there is neither an answer nor a draft. */
const saveFollowUpDraftIfMissing = (database, readingId, text, at) => database.run(
  `UPDATE readings SET followup_draft=$1, updated_at=$2
   WHERE id=$3 AND followup_answer IS NULL AND followup_draft IS NULL`,
  [text, at, readingId],
);
const saveFollowUpDraftIfUnchanged = (database, readingId, text, replaces, at) => database.run(
  `UPDATE readings SET followup_draft=$1, updated_at=$2
   WHERE id=$3 AND md5(NULLIF(followup_draft,'')) IS NOT DISTINCT FROM $4`,
  [text, at, readingId, replaces],
);
const saveFollowUpAnswer = (database, readingId, text, at) => database.run(
  `UPDATE readings SET followup_answer=$1, followup_answered_at=COALESCE(followup_answered_at,$2),
     followup_draft=NULL, updated_at=$2 WHERE id=$3`,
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
/** All of them, and those made since each of three times. */
const countOverPeriods = (database, [day, week, month]) => database.one(
  `SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE created_at>=$1)::int AS day,
     COUNT(*) FILTER (WHERE created_at>=$2)::int AS week, COUNT(*) FILTER (WHERE created_at>=$3)::int AS month
   FROM readings`, [day, week, month],
);
const countByDaySince = (database, sinceIso) => database.all(
  'SELECT SUBSTR(created_at,1,10) AS day, COUNT(*)::int AS c FROM readings WHERE created_at>=$1 GROUP BY 1', [sinceIso],
);
const countByType = (database) => database.all(
  'SELECT type, COUNT(*)::int AS c FROM readings GROUP BY type ORDER BY c DESC',
);

module.exports = {
  assignOwner, changeStatus, countByDaySince, countByType, countOverPeriods, deleteAnonymousBefore, deleteById, findAccess, findById,
  findByRequest, findDaily, findForView, findOwnedOrAnonymous, findShared, findStatusById,
  findWithOwnerEmail, insertDaily, insertReading, lockById, lockSource, saveAdminNotes, saveDeepInsights, saveDeepInsightsDraft,
  saveDetailedReport, saveDraftIfMissing, saveDraftIfUnchanged,
  saveFollowUpAnswer, saveFollowUpDraft, saveFollowUpDraftIfMissing, saveFollowUpDraftIfUnchanged, saveFollowUpQuestion, saveOutcome, saveSimpleReport, setShareKey,
};

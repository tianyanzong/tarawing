'use strict';
// Work to be done after the request that asked for it. One row is one job; finished
// rows are removed unless somebody still reads how it went.

const insert = (database, { id, kind, payload, dedupeKey, userId, readingId, maxAttempts, at }) => database.one(
  `INSERT INTO jobs (id,kind,status,payload,dedupe_key,user_id,reading_id,max_attempts,run_at,created_at,updated_at)
   VALUES ($1,$2,'queued',$3,$4,$5,$6,$7,$8,$8,$8)
   ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL AND status IN ('queued','running') DO NOTHING
   RETURNING *`,
  [id, kind, JSON.stringify(payload), dedupeKey, userId, readingId, maxAttempts, at],
);
/** The unfinished job of this name; asked for again, one that is waiting for its next try is due now. */
const hasten = (database, dedupeKey, at) => database.one(
  `UPDATE jobs SET run_at=CASE WHEN status='queued' THEN LEAST(run_at,$2) ELSE run_at END
   WHERE dedupe_key=$1 AND status IN ('queued','running') RETURNING *`, [dedupeKey, at],
);
const findForReading = (database, jobId, readingId) => database.one(
  'SELECT * FROM jobs WHERE id=$1 AND reading_id=$2', [jobId, readingId],
);

/**
 * Takes the next job that is due, or one whose worker stopped renewing its lease.
 * SKIP LOCKED: two processes asking together get two different jobs.
 */
const claim = (database, kinds, { at, leaseUntil }) => database.one(
  `UPDATE jobs SET status='running', attempts=attempts+1, locked_until=$3, updated_at=$2
   WHERE id=(SELECT id FROM jobs
     WHERE kind=ANY($1) AND ((status='queued' AND run_at<=$2) OR (status='running' AND locked_until<=$2))
     ORDER BY run_at LIMIT 1 FOR UPDATE SKIP LOCKED)
   RETURNING *`,
  [kinds, at, leaseUntil],
);
// The number of the attempt is the worker's claim: one that lost its lease changes nothing.
const renew = (database, job, leaseUntil) => database.run(
  "UPDATE jobs SET locked_until=$1 WHERE id=$2 AND attempts=$3 AND status='running'", [leaseUntil, job.id, job.attempts],
);
const remove = (database, job) => database.run(
  "DELETE FROM jobs WHERE id=$1 AND attempts=$2 AND status='running'", [job.id, job.attempts],
);
const finish = (database, job, { status, error = null, at }) => database.run(
  `UPDATE jobs SET status=$1, last_error=$2, payload='{}', locked_until=NULL, updated_at=$3
   WHERE id=$4 AND attempts=$5 AND status='running'`,
  [status, error, at, job.id, job.attempts],
);
const retryAt = (database, job, { runAt, error, at }) => database.run(
  `UPDATE jobs SET status='queued', run_at=$1, last_error=$2, locked_until=NULL, updated_at=$3
   WHERE id=$4 AND attempts=$5 AND status='running'`,
  [runAt, error, at, job.id, job.attempts],
);
const deleteEndedBefore = (database, cutoff) => database.run(
  "DELETE FROM jobs WHERE status IN ('done','failed') AND updated_at<$1", [cutoff],
);

module.exports = { claim, deleteEndedBefore, findForReading, finish, hasten, insert, remove, renew, retryAt };

'use strict';
// Puts work into the database, so a restart or a slow outside service loses none.
// Pass a transaction's handle, and the work exists only if the transaction does.
const { id, now } = require('../db');
const jobsRepo = require('../repositories/jobs');

const listeners = new Set();
/** Lets a runner in this process start sooner than its next look at the table. */
function onEnqueue(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * The stored job. With a `dedupeKey`, one unfinished job stands for them all.
 * Keep secrets and addresses out of `payload`: look them up when the job runs.
 */
async function enqueue(database, {
  kind, payload = {}, dedupeKey = null, userId = null, readingId = null, maxAttempts = 3,
}) {
  const row = { id: id('job'), kind, payload, dedupeKey, userId, readingId, maxAttempts, at: now() };
  let job = await jobsRepo.insert(database, row);
  if (!job) {
    // The one standing in the way may have ended between the two statements.
    job = await jobsRepo.hasten(database, dedupeKey, row.at) || await jobsRepo.insert(database, row);
  }
  for (const listener of listeners) listener(kind);
  return job;
}

module.exports = { enqueue, onEnqueue };

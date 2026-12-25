'use strict';
// Does the queued work: a few jobs of each lane at a time, so slow AI replies never
// hold up emails. A lease is renewed while a job runs; when the process dies the
// lease runs out and another process carries on. A job can therefore run twice, and
// its handler must allow for that.
const { db, now } = require('../db');
const jobsRepo = require('../repositories/jobs');
const { logger } = require('../utils/logger');
const { onEnqueue } = require('./jobQueue');

/** A failure that trying again cannot mend. */
class FinalJobError extends Error {}

const later = (ms) => new Date(Date.now() + ms).toISOString();

/**
 * `handlers[kind]`: `run(payload, job)`, `delaysMs` between attempts, and optionally
 * `failed(job, error)` for each failure to be retried, `giveUp(job, error)` for the last one, and `keep`
 * when somebody reads how the job ended.
 */
function createRunner({ lanes, handlers, database = db, pollMs = 5000, leaseMs = 60_000 }) {
  const state = lanes.map((lane) => ({ ...lane, active: 0, looking: false, again: false }));
  const running = new Set();
  const heartbeats = new Set();
  let stopped = true;
  let dead = false;
  let timer = null;
  let unsubscribe = null;

  async function settle(job, handler, error) {
    if (!error) {
      if (handler.keep) await jobsRepo.finish(database, job, { status: 'done', at: now() });
      else await jobsRepo.remove(database, job);
      return;
    }
    const message = String(error.message || error).slice(0, 500);
    if (!(error instanceof FinalJobError) && job.attempts < job.max_attempts) {
      const delay = handler.delaysMs[Math.min(job.attempts, handler.delaysMs.length) - 1];
      const { rowCount } = await jobsRepo.retryAt(database, job, { runAt: later(delay), error: message, at: now() });
      if (rowCount) await handler.failed?.(job, error);
      return;
    }
    const { rowCount } = await jobsRepo.finish(database, job, { status: 'failed', error: message, at: now() });
    if (rowCount) await handler.giveUp?.(job, error);
  }

  /** Renews the lease until stopped, one request at a time: a slow database is not asked again before it answers. */
  function keepLease(job) {
    let asking = false;
    let missed = false;
    async function beat() {
      if (asking) { missed = true; return; }
      asking = true;
      try {
        do {
          missed = false;
          await jobsRepo.renew(database, job, later(leaseMs))
            .catch((err) => logger.warn('Could not renew a job', { err, jobId: job.id }));
          // An answer that took longer than a beat brought a lease that is already old.
        } while (missed && heartbeats.has(heartbeat));
      } finally {
        asking = false;
      }
    }
    const heartbeat = setInterval(beat, leaseMs / 3);
    heartbeats.add(heartbeat);
    return () => {
      clearInterval(heartbeat);
      heartbeats.delete(heartbeat);
    };
  }

  async function perform(job) {
    const handler = handlers[job.kind];
    const releaseLease = keepLease(job);
    let error = null;
    try {
      // Its last attempt never came back: the process died in it.
      if (job.attempts > job.max_attempts) throw new FinalJobError('The work was interrupted too often.');
      await handler.run(job.payload, job);
    } catch (err) {
      error = err;
      logger.warn('A queued job failed', { err, jobId: job.id, kind: job.kind, attempt: job.attempts });
    } finally {
      releaseLease();
    }
    if (dead) return;
    // Not settled: the lease runs out and the job is tried again.
    await settle(job, handler, error).catch((err) => logger.error('Could not record how a job ended', { err, jobId: job.id }));
  }

  async function fill(lane) {
    if (lane.looking) { lane.again = true; return; }
    lane.looking = true;
    try {
      do {
        lane.again = false;
        while (!stopped && lane.active < lane.width) {
          const job = await jobsRepo.claim(database, lane.kinds, { at: now(), leaseUntil: later(leaseMs) });
          if (!job) break;
          lane.active += 1;
          const work = perform(job).finally(() => {
            lane.active -= 1;
            running.delete(work);
            if (!stopped) fill(lane);
          });
          running.add(work);
        }
      } while (lane.again && !stopped);
    } catch (err) {
      logger.error('Could not look for queued work', { err });
    } finally {
      lane.looking = false;
    }
  }

  function halt() {
    stopped = true;
    clearInterval(timer);
    unsubscribe?.();
  }

  return {
    start() {
      stopped = false;
      const look = () => state.forEach(fill);
      timer = setInterval(look, pollMs);
      timer.unref();
      // A little later: the transaction that added the job may still be open.
      unsubscribe = onEnqueue((kind) => setTimeout(() => {
        if (!stopped) state.filter((lane) => lane.kinds.includes(kind)).forEach(fill);
      }, 100).unref());
      look();
    },
    /** Takes no new work and waits for what is running. */
    async stop() {
      halt();
      await Promise.all(running);
    },
    /** Drops everything at once, as a killed process does. */
    kill() {
      halt();
      dead = true;
      heartbeats.forEach(clearInterval);
      heartbeats.clear();
    },
  };
}

module.exports = { FinalJobError, createRunner };

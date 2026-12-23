'use strict';
// Limits attempts per key. The counts live in PostgreSQL, so a restart does not
// give a password guesser a fresh start, and every process counts the same ones.
// Each process also counts in memory, so the limit still holds when the database
// is slow or cannot be reached.
const { db } = require('../db');
const rateLimitsRepo = require('../repositories/rateLimits');
const { logger } = require('../utils/logger');

const MAX_LOCAL_KEYS = 20000;
// One set of counts for each database handle (tests use their own).
const localCounts = new WeakMap();

function dropExpired(counts, nowMs) {
  for (const [key, entry] of counts) if (entry.resetAt <= nowMs) counts.delete(key);
}

/** This process's own count of `key`, including this attempt. Never waits. */
function countLocally(database, key, windowMs, nowMs) {
  let counts = localCounts.get(database);
  if (!counts) localCounts.set(database, counts = new Map());
  let entry = counts.get(key);
  if (!entry || entry.resetAt <= nowMs) {
    if (counts.size >= MAX_LOCAL_KEYS) {
      dropExpired(counts, nowMs);
      // Still full: forget the oldest, which PostgreSQL goes on counting.
      if (counts.size >= MAX_LOCAL_KEYS) counts.delete(counts.keys().next().value);
    }
    counts.set(key, entry = { count: 0, resetAt: nowMs + windowMs });
  }
  entry.count += 1;
  return entry.count;
}

/**
 * True while `key` has made at most `max` attempts in the window. If the shared
 * counters cannot be read, this process's own count decides: sign-in keeps
 * working, guessing stays limited, and the failure is logged for an admin to see.
 */
async function allow(key, max, windowMs, database = db) {
  return (await count(key, windowMs, database, max)) <= max;
}

/** How many attempts `key` has made in the window, this one included. Above `max` it is not exact. */
async function count(key, windowMs, database = db, max = Infinity) {
  const nowMs = Date.now();
  // Counted before any wait, so a burst cannot get ahead of a slow database, and
  // refused attempts add no queries to it.
  const local = countLocally(database, key, windowMs, nowMs);
  if (local > max) return local;
  try {
    const row = await rateLimitsRepo.hit(database, key, windowMs, nowMs);
    const shared = Number(row?.count);
    if (!row || !Number.isFinite(shared)) throw new Error('The rate limit counter returned no count.');
    return shared;
  } catch (err) {
    logger.error('Rate limit counters unavailable; counting in this process only', { err, key: key.split(':')[0] });
    return local;
  }
}

/** Starts the count of `key` again, after the right password. Failing is logged, never thrown. */
async function forget(key, database = db) {
  localCounts.get(database)?.delete(key);
  try {
    await rateLimitsRepo.remove(database, key);
  } catch (err) {
    logger.error('Could not clear a rate limit counter', { err });
  }
}

/** Removes counters whose window has run out. Failing is logged, never thrown. */
async function purgeExpired(database = db) {
  const counts = localCounts.get(database);
  if (counts) dropExpired(counts, Date.now());
  try {
    await rateLimitsRepo.purgeExpired(database, Date.now());
  } catch (err) {
    logger.error('Could not purge expired rate limit counters', { err });
  }
}

module.exports = { allow, count, forget, purgeExpired };

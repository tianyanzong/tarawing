'use strict';
// Queued work, stored images, the audit log, rate limits and visitor statistics.

async function createOperations(database) {
  // Work done after a request: emails and AI drafts. See services/jobRunner.js.
  await database.run(`CREATE TABLE IF NOT EXISTS jobs (
    id            TEXT PRIMARY KEY,
    kind          TEXT NOT NULL,
    status        TEXT NOT NULL,   -- queued|running|done|failed
    payload       JSONB NOT NULL,
    dedupe_key    TEXT,
    user_id       TEXT REFERENCES users(id) ON DELETE CASCADE,
    reading_id    TEXT REFERENCES readings(id) ON DELETE CASCADE,
    attempts      INTEGER NOT NULL DEFAULT 0,
    max_attempts  INTEGER NOT NULL,
    run_at        TEXT NOT NULL,
    locked_until  TEXT,
    last_error    TEXT,
    created_at    TEXT NOT NULL,
    updated_at    TEXT NOT NULL
  )`);
  await database.run("CREATE INDEX IF NOT EXISTS idx_jobs_unfinished ON jobs(run_at) WHERE status IN ('queued','running')");
  await database.run("CREATE UNIQUE INDEX IF NOT EXISTS idx_jobs_dedupe ON jobs(dedupe_key) WHERE dedupe_key IS NOT NULL AND status IN ('queued','running')");
  await database.run('CREATE INDEX IF NOT EXISTS idx_jobs_user ON jobs(user_id) WHERE user_id IS NOT NULL');
  await database.run('CREATE INDEX IF NOT EXISTS idx_jobs_reading ON jobs(reading_id) WHERE reading_id IS NOT NULL');

  await database.run(`CREATE TABLE IF NOT EXISTS payment_images (
    id          TEXT PRIMARY KEY,   -- SHA-256 of the uploaded data URL
    mime        TEXT NOT NULL,
    data        BYTEA NOT NULL,
    created_at  TEXT NOT NULL
  )`);

  await database.run(`CREATE TABLE IF NOT EXISTS audit_logs (
    id          TEXT PRIMARY KEY,
    admin_id    TEXT,
    admin_name  TEXT,
    action      TEXT NOT NULL,
    target      TEXT,
    meta        JSONB,
    created_at  TEXT NOT NULL
  )`);
  await database.run('CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC)');
  await database.run('CREATE INDEX IF NOT EXISTS idx_audit_logs_action_created ON audit_logs(action,created_at DESC)');

  // Attempt counters for the rate limiter, shared by every process and restart.
  await database.run(`CREATE TABLE IF NOT EXISTS rate_limit_buckets (
    key       TEXT PRIMARY KEY,
    count     INTEGER NOT NULL,
    reset_at  BIGINT NOT NULL
  )`);
  await database.run('CREATE INDEX IF NOT EXISTS idx_rate_limit_reset ON rate_limit_buckets(reset_at)');

  // Calls to AI providers and their tokens, without the customer or the reading.
  await database.run(`CREATE TABLE IF NOT EXISTS ai_calls (
    id             TEXT PRIMARY KEY,
    at             TEXT NOT NULL,
    provider_id    TEXT NOT NULL,
    model          TEXT NOT NULL,
    outcome        TEXT NOT NULL,   -- used|unusable|failed
    input_tokens   INTEGER,
    output_tokens  INTEGER
  )`);
  await database.run('CREATE INDEX IF NOT EXISTS idx_ai_calls_at ON ai_calls(at)');

  // Requests, server errors and slow answers of each route in each hour, for 30 days.
  await database.run(`CREATE TABLE IF NOT EXISTS request_stats (
    hour      TEXT NOT NULL,   -- 2026-12-27T04, UTC
    route     TEXT NOT NULL,   -- as in the code: GET /api/readings/:id
    requests  INTEGER NOT NULL,
    errors    INTEGER NOT NULL,
    slow      INTEGER NOT NULL,
    total_ms  BIGINT NOT NULL,
    max_ms    INTEGER NOT NULL,
    PRIMARY KEY (hour, route)
  )`);

  // Visitor statistics: raw rows are pruned after 30 days, daily totals stay.
  await database.run(`CREATE TABLE IF NOT EXISTS page_views (
    id         TEXT PRIMARY KEY,
    at         TEXT NOT NULL,
    day        TEXT NOT NULL,
    path       TEXT NOT NULL,
    referrer   TEXT,
    visitor    TEXT NOT NULL,
    device     TEXT NOT NULL,
    signed_in  BOOLEAN NOT NULL DEFAULT false
  )`);
  await database.run('CREATE INDEX IF NOT EXISTS idx_page_views_day ON page_views(day,path)');
  await database.run('CREATE INDEX IF NOT EXISTS idx_page_views_at ON page_views(at DESC)');
  await database.run(`CREATE TABLE IF NOT EXISTS visit_daily (
    day              TEXT PRIMARY KEY,
    views            INTEGER NOT NULL,
    visitors         INTEGER NOT NULL,
    signed_in_views  INTEGER NOT NULL
  )`);
  await database.run(`CREATE TABLE IF NOT EXISTS visit_daily_pages (
    day       TEXT NOT NULL,
    path      TEXT NOT NULL,
    views     INTEGER NOT NULL,
    visitors  INTEGER NOT NULL,
    PRIMARY KEY (day, path)
  )`);
}

module.exports = { createOperations };

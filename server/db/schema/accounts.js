'use strict';
// Users, their one-time links, and admins.
const { now } = require('../pool');

async function createAccounts(database) {
  await database.run(`CREATE TABLE IF NOT EXISTS users (
    id           TEXT PRIMARY KEY,
    name         TEXT NOT NULL,
    email        TEXT NOT NULL UNIQUE,
    password     TEXT NOT NULL,
    role         TEXT NOT NULL DEFAULT 'normal', -- normal|banned_temp|banned_perm
    last_active  TEXT,
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL
  )`);
  await database.run('ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TEXT');
  // Set while an account is being deleted, so nothing is bought meanwhile.
  await database.run('ALTER TABLE users ADD COLUMN IF NOT EXISTS deleting_at TEXT');
  // Raised by every password change; sign-in tokens carrying an older number are refused.
  await database.run('ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0');
  const verifiedBackfill = await database.one(
    'SELECT key FROM schema_migrations WHERE key=$1',
    ['users.email_verified_at_backfill_v1'],
  );
  if (!verifiedBackfill) {
    await database.run(
      'UPDATE users SET email_verified_at=COALESCE(updated_at,created_at) WHERE email_verified_at IS NULL',
    );
    await database.run(
      'INSERT INTO schema_migrations (key,applied_at) VALUES ($1,$2)',
      ['users.email_verified_at_backfill_v1', now()],
    );
  }

  await database.run(`CREATE TABLE IF NOT EXISTS auth_tokens (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash  TEXT NOT NULL UNIQUE,
    purpose     TEXT NOT NULL,
    expires_at  TEXT NOT NULL,
    used_at     TEXT,
    created_at  TEXT NOT NULL
  )`);
  await database.run(`CREATE INDEX IF NOT EXISTS idx_auth_tokens_user_purpose
    ON auth_tokens(user_id,purpose,created_at DESC)`);

  // One row for each sign-in. `device` is a name of ours, never what the browser sent.
  await database.run(`CREATE TABLE IF NOT EXISTS user_sessions (
    id            TEXT PRIMARY KEY,
    user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_version INTEGER NOT NULL,
    device        TEXT NOT NULL,
    created_at    TEXT NOT NULL,
    last_seen_at  TEXT NOT NULL
  )`);
  await database.run('CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions(user_id)');

  await database.run(`CREATE TABLE IF NOT EXISTS admins (
    id           TEXT PRIMARY KEY,
    username     TEXT NOT NULL UNIQUE,
    password     TEXT NOT NULL,
    role         TEXT NOT NULL DEFAULT 'admin', -- super|admin
    permissions  TEXT NOT NULL DEFAULT '[]',    -- JSON array of domains
    status       TEXT NOT NULL DEFAULT 'enabled', -- enabled|disabled
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL
  )`);

  // Raised by every admin password change, like users.token_version.
  await database.run('ALTER TABLE admins ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0');
  // Two-step sign-in: the secrets are encrypted, recovery codes are hashes.
  await database.run('ALTER TABLE admins ADD COLUMN IF NOT EXISTS totp_secret TEXT');
  await database.run('ALTER TABLE admins ADD COLUMN IF NOT EXISTS totp_pending TEXT');
  await database.run('ALTER TABLE admins ADD COLUMN IF NOT EXISTS totp_last_step INTEGER');
  await database.run("ALTER TABLE admins ADD COLUMN IF NOT EXISTS totp_recovery TEXT NOT NULL DEFAULT '[]'");

  await database.run(`CREATE INDEX IF NOT EXISTS idx_users_page ON users(created_at DESC,id DESC)`);
}

module.exports = { createAccounts };

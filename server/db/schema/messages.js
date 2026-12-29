'use strict';
// Notices to customers, and consultations.

async function createMessages(database) {
  await database.run(`CREATE TABLE IF NOT EXISTS notifications (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type        TEXT NOT NULL,
    message     TEXT NOT NULL,
    is_read     BOOLEAN NOT NULL DEFAULT false,
    created_at  TEXT NOT NULL
  )`);
  // A notice from before titles has none, and leads nowhere.
  await database.run('ALTER TABLE notifications ADD COLUMN IF NOT EXISTS title TEXT');
  await database.run('ALTER TABLE notifications ADD COLUMN IF NOT EXISTS link TEXT');
  // What an admin wrote by hand, to one customer (`user_id`) or to all; each copy names it.
  await database.run(`CREATE TABLE IF NOT EXISTS admin_messages (
    id           TEXT PRIMARY KEY,
    request_id   TEXT NOT NULL UNIQUE,
    audience     TEXT NOT NULL, -- one|all
    user_id      TEXT REFERENCES users(id) ON DELETE CASCADE,
    title        TEXT NOT NULL,
    message      TEXT NOT NULL,
    link         TEXT,
    sent_by      TEXT NOT NULL,
    sent_at      TEXT NOT NULL,
    recipients   INTEGER NOT NULL DEFAULT 0,
    withdrawn_at TEXT
  )`);
  await database.run('CREATE INDEX IF NOT EXISTS idx_admin_messages_sent ON admin_messages(sent_at DESC)');
  await database.run('CREATE INDEX IF NOT EXISTS idx_admin_messages_user ON admin_messages(user_id) WHERE user_id IS NOT NULL');
  await database.run('ALTER TABLE notifications ADD COLUMN IF NOT EXISTS message_id TEXT REFERENCES admin_messages(id) ON DELETE SET NULL');
  await database.run('CREATE INDEX IF NOT EXISTS idx_notif_message ON notifications(message_id) WHERE message_id IS NOT NULL');
  // Newest first for one person; its first column alone serves counting and removing.
  await database.run('CREATE INDEX IF NOT EXISTS idx_notif_user_created ON notifications(user_id,created_at DESC)');
  await database.run('DROP INDEX IF EXISTS idx_notif_user');

  await database.run(`CREATE TABLE IF NOT EXISTS consultations (
    id          TEXT PRIMARY KEY,
    user_id     TEXT REFERENCES users(id) ON DELETE SET NULL,
    name        TEXT,
    contact     TEXT,
    question    TEXT NOT NULL,
    status      TEXT NOT NULL DEFAULT 'open', -- awaiting_payment|open|answered|closed
    admin_reply TEXT,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
  )`);

  // The order that pays for the question; an admin sees it only once that order is paid.
  await database.run('ALTER TABLE consultations ADD COLUMN IF NOT EXISTS order_id TEXT REFERENCES orders(id) ON DELETE SET NULL');

  await database.run('CREATE INDEX IF NOT EXISTS idx_consultations_user_page ON consultations(user_id,created_at DESC)');
  await database.run('CREATE INDEX IF NOT EXISTS idx_consultations_order ON consultations(order_id) WHERE order_id IS NOT NULL');
  await database.run('CREATE INDEX IF NOT EXISTS idx_consultations_status_page ON consultations(status,created_at DESC)');
}

module.exports = { createMessages };

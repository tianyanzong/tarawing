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
  await database.run(`CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id)`);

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

'use strict';
// Articles, the FAQ and the settings rows.

async function createContent(database) {
  await database.run(`CREATE TABLE IF NOT EXISTS articles (
    id          TEXT PRIMARY KEY,
    title       TEXT NOT NULL,
    slug        TEXT NOT NULL UNIQUE,
    category    TEXT NOT NULL,
    body        TEXT NOT NULL,
    published   BOOLEAN NOT NULL DEFAULT true,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
  )`);

  await database.run(`CREATE TABLE IF NOT EXISTS faq (
    id          TEXT PRIMARY KEY,
    question    TEXT NOT NULL,
    answer      TEXT NOT NULL,
    category    TEXT NOT NULL DEFAULT 'general',
    sort_order  INTEGER NOT NULL DEFAULT 0,
    published   BOOLEAN NOT NULL DEFAULT true,
    created_at  TEXT NOT NULL
  )`);

  await database.run(`CREATE TABLE IF NOT EXISTS settings (
    key         TEXT PRIMARY KEY,
    value       JSONB NOT NULL,
    updated_at  TEXT NOT NULL
  )`);

  // Raised by every save, so a save from an older copy is noticed.
  await database.run('ALTER TABLE settings ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1');
}

module.exports = { createContent };

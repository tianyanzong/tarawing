'use strict';
// Readings of every type, with their reports.

async function createReadings(database) {
  // type: astrology_natal | tarot | playing_cards | lenormand_pair |
  //       holy_triangle | gypsy_cross | hexagram | solomon_star | seven_planets
  // Report pipeline, free -> paid -> paid:
  //   simple_report       — free, generated on demand by a deterministic
  //                         server-side algorithm (server/services/reportService.js)
  //   detailed_report     — same algorithm but deeper; always viewable after
  //                         skip/QR submission, but Deep Insights remains
  //                         locked until an admin verifies payment.
  //   deep_insights_report — paid (tier 'deep_insights'), AI-written; either
  //                         auto-generated on payment (settings.aiMechanism)
  //                         or written/triggered manually by an admin
  await database.run(`CREATE TABLE IF NOT EXISTS readings (
    id                    TEXT PRIMARY KEY,
    user_id               TEXT REFERENCES users(id) ON DELETE CASCADE,
    type                  TEXT NOT NULL,
    question              TEXT,
    status                TEXT NOT NULL DEFAULT 'new', -- new|detail_unpaid|detail_tobepaid|detail_paid
    input_data            JSONB,
    result_basic          JSONB,
    simple_report         TEXT,
    detailed_report       TEXT,
    ai_prompt             TEXT, -- no longer written: the prompt is built when it is needed
    deep_insights_report  TEXT,
    admin_notes           TEXT,
    share_key             TEXT,
    created_at            TEXT NOT NULL,
    updated_at            TEXT NOT NULL
  )`);
  await database.run('ALTER TABLE readings ADD COLUMN IF NOT EXISTS ai_prompt TEXT');
  // Deep Insights written but not yet published to the customer.
  await database.run('ALTER TABLE readings ADD COLUMN IF NOT EXISTS deep_insights_draft TEXT');
  // Each report as a document of sections; the TEXT column is its plain form.
  // One follow-up question on a published Deep Insights report, answered the same way.
  for (const column of ['followup_question', 'followup_asked_at', 'followup_draft', 'followup_answer', 'followup_answered_at']) {
    await database.run(`ALTER TABLE readings ADD COLUMN IF NOT EXISTS ${column} TEXT`);
  }
  for (const column of ['simple_report_doc', 'detailed_report_doc', 'deep_insights_report_doc', 'deep_insights_draft_doc']) {
    await database.run(`ALTER TABLE readings ADD COLUMN IF NOT EXISTS ${column} JSONB`);
  }
  // When a detailed report was opened without paying, and why: 'member' (their level makes it
  // free), 'new_account' (the free days) or 'price' (it costs nobody anything).
  await database.run('ALTER TABLE readings ADD COLUMN IF NOT EXISTS detail_opened_at TEXT');
  await database.run('ALTER TABLE readings ADD COLUMN IF NOT EXISTS detail_free_by TEXT');
  // What the owner says came of it; theirs alone.
  await database.run('ALTER TABLE readings ADD COLUMN IF NOT EXISTS outcome_note TEXT');
  await database.run('ALTER TABLE readings ADD COLUMN IF NOT EXISTS outcome_at TEXT');
  // The seed the cards were dealt from, for their owner to repeat the draw. Never part of
  // result_basic, which a share link shows. Null for charts and readings from before it.
  await database.run('ALTER TABLE readings ADD COLUMN IF NOT EXISTS draw_proof JSONB');
  // The browser's number for one draw: asking again gives the stored reading, not new cards.
  await database.run('ALTER TABLE readings ADD COLUMN IF NOT EXISTS request_id TEXT');
  await database.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_readings_request ON readings(request_id) WHERE request_id IS NOT NULL');
  // One daily card per person per day.
  await database.run(`CREATE UNIQUE INDEX IF NOT EXISTS idx_readings_daily
    ON readings (user_id, (input_data->>'dailyDate')) WHERE input_data->>'dailyDate' IS NOT NULL`);
  // The two `_page` indexes below cover these: the first column of a longer index serves alone.
  await database.run(`DROP INDEX IF EXISTS idx_readings_user, idx_readings_type`);
  await database.run(`CREATE INDEX IF NOT EXISTS idx_readings_share_key ON readings(share_key)`);
  await database.run(`CREATE INDEX IF NOT EXISTS idx_readings_user_page ON readings(user_id,created_at DESC,id DESC)`);
  await database.run(`CREATE INDEX IF NOT EXISTS idx_readings_type_page ON readings(type,created_at DESC,id DESC)`);
  await database.run(`CREATE INDEX IF NOT EXISTS idx_readings_page ON readings(created_at DESC,id DESC)`);
}

module.exports = { createReadings };

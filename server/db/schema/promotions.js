'use strict';
// Discount codes, personal coupons and invitations. How often a code was used is not
// kept here: it follows from the orders that name it (see `repositories/promos.js`).

async function createPromotions(database) {
  // One row is one code. Codes made together share `batch_id`; any other code has its own id there.
  await database.run(`CREATE TABLE IF NOT EXISTS promo_codes (
    id               TEXT PRIMARY KEY,
    batch_id         TEXT NOT NULL,
    code             TEXT NOT NULL,
    kind             TEXT NOT NULL,   -- site: anybody | single: the first account to use it | personal: one account
    source           TEXT NOT NULL,   -- admin|welcome|referral
    name             TEXT NOT NULL,
    channel          TEXT,
    percent_off      INTEGER,
    amount_off_cents INTEGER,
    min_cents        INTEGER NOT NULL DEFAULT 0,
    products         JSONB,           -- null: every product
    user_id          TEXT REFERENCES users(id) ON DELETE CASCADE,
    max_uses         INTEGER,         -- null: no limit
    once_per_user    BOOLEAN NOT NULL DEFAULT false,
    show_at_checkout BOOLEAN NOT NULL DEFAULT false,
    starts_at        TEXT NOT NULL,
    ends_at          TEXT NOT NULL,
    status           TEXT NOT NULL DEFAULT 'active', -- active|paused|ended
    created_by       TEXT,
    created_at       TEXT NOT NULL,
    updated_at       TEXT NOT NULL,
    CHECK ((percent_off IS NULL) <> (amount_off_cents IS NULL))
  )`);
  // When its owner was told that it is about to end.
  await database.run('ALTER TABLE promo_codes ADD COLUMN IF NOT EXISTS expiry_told_at TEXT');
  await database.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_promo_codes_code ON promo_codes(code)');
  await database.run('CREATE INDEX IF NOT EXISTS idx_promo_codes_batch ON promo_codes(batch_id)');
  await database.run('CREATE INDEX IF NOT EXISTS idx_promo_codes_user ON promo_codes(user_id) WHERE user_id IS NOT NULL');
  // One new-customer coupon for each account.
  await database.run("CREATE UNIQUE INDEX IF NOT EXISTS idx_promo_codes_one_welcome ON promo_codes(user_id) WHERE source='welcome'");

  // The code an order is priced with, and until when an unpaid order keeps it.
  await database.run('ALTER TABLE orders ADD COLUMN IF NOT EXISTS promo_id TEXT REFERENCES promo_codes(id) ON DELETE SET NULL');
  await database.run('ALTER TABLE orders ADD COLUMN IF NOT EXISTS promo_code TEXT');
  await database.run('ALTER TABLE orders ADD COLUMN IF NOT EXISTS promo_held_until TEXT');
  await database.run('CREATE INDEX IF NOT EXISTS idx_orders_promo ON orders(promo_id) WHERE promo_id IS NOT NULL');

  await database.run('ALTER TABLE users ADD COLUMN IF NOT EXISTS invite_code TEXT');
  await database.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_invite_code ON users(invite_code) WHERE invite_code IS NOT NULL');
  // Who invited whom. An account was invited once or never, so a friend brings one reward at most.
  await database.run(`CREATE TABLE IF NOT EXISTS referrals (
    friend_id    TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    inviter_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status       TEXT NOT NULL DEFAULT 'waiting', -- waiting|rewarded|over_limit
    promo_id     TEXT REFERENCES promo_codes(id) ON DELETE SET NULL,
    created_at   TEXT NOT NULL,
    decided_at   TEXT,
    CHECK (friend_id <> inviter_id)
  )`);
  await database.run('CREATE INDEX IF NOT EXISTS idx_referrals_inviter ON referrals(inviter_id,created_at DESC)');
  await database.run("CREATE INDEX IF NOT EXISTS idx_referrals_waiting ON referrals(created_at) WHERE status='waiting'");
}

module.exports = { createPromotions };

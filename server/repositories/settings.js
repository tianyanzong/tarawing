'use strict';

/** The single admin-editable site settings blob. */
async function getSiteValue(database) {
  const row = await database.one("SELECT value FROM settings WHERE key='site'");
  return row?.value || {};
}

/** `{ value, version }`: the version goes up with every save. */
async function getSite(database) {
  const row = await database.one("SELECT value,version FROM settings WHERE key='site'");
  return { value: row?.value || {}, version: row?.version || 1 };
}

/** The notices an admin has worded, without the rest of the settings. */
async function getNotificationTemplates(database) {
  const row = await database.one("SELECT value->'notificationTemplates' AS templates FROM settings WHERE key='site'");
  return Array.isArray(row?.templates) ? row.templates : [];
}

/** Changes nothing when the settings are no longer the version these changes were made to. */
function saveSiteValue(database, value, version, at) {
  return database.run(
    `INSERT INTO settings (key,value,updated_at,version) VALUES ('site',$1,$2,$3+1)
     ON CONFLICT (key) DO UPDATE SET value=$1, updated_at=$2, version=$3+1 WHERE settings.version=$3`,
    [JSON.stringify(value), at, version],
  );
}

/** Kept apart from the site settings, which any `settings` admin may change. */
async function getAdminSecurity(database) {
  const row = await database.one("SELECT value FROM settings WHERE key='admin_security'");
  return row?.value || {};
}

function saveAdminSecurity(database, value, at) {
  return database.run(
    "INSERT INTO settings (key,value,updated_at) VALUES ('admin_security',$1,$2) ON CONFLICT (key) DO UPDATE SET value=$1, updated_at=$2",
    [JSON.stringify(value), at],
  );
}

/** Switches only a super admin may turn, kept apart for the same reason. */
async function getFeatures(database) {
  const row = await database.one("SELECT value FROM settings WHERE key='features'");
  return row?.value || {};
}

function saveFeatures(database, value, at) {
  return database.run(
    "INSERT INTO settings (key,value,updated_at) VALUES ('features',$1,$2) ON CONFLICT (key) DO UPDATE SET value=$1, updated_at=$2",
    [JSON.stringify(value), at],
  );
}

/** Membership prices and discounts: their own row, never part of the site settings. */
async function getMembership(database) {
  const row = await database.one("SELECT value FROM settings WHERE key='membership'");
  return row?.value || null;
}

function saveMembership(database, value, at) {
  return database.run(
    "INSERT INTO settings (key,value,updated_at) VALUES ('membership',$1,$2) ON CONFLICT (key) DO UPDATE SET value=$1, updated_at=$2",
    [JSON.stringify(value), at],
  );
}

/** Stripe's switch and keys (the keys encrypted): their own row, never part of the site settings. */
async function getStripe(database) {
  const row = await database.one("SELECT value FROM settings WHERE key='stripe'");
  return row?.value || {};
}

function saveStripe(database, value, at) {
  return database.run(
    "INSERT INTO settings (key,value,updated_at) VALUES ('stripe',$1,$2) ON CONFLICT (key) DO UPDATE SET value=$1, updated_at=$2",
    [JSON.stringify(value), at],
  );
}

/** The terms of the new-customer coupon and the invitation reward: their own row, like the prices. */
async function getPromotions(database) {
  const row = await database.one("SELECT value FROM settings WHERE key='promotions'");
  return row?.value || null;
}

function savePromotions(database, value, at) {
  return database.run(
    "INSERT INTO settings (key,value,updated_at) VALUES ('promotions',$1,$2) ON CONFLICT (key) DO UPDATE SET value=$1, updated_at=$2",
    [JSON.stringify(value), at],
  );
}

module.exports = {
  getPromotions, savePromotions,
  getAdminSecurity, getFeatures, getMembership, getNotificationTemplates, getSite, getSiteValue, getStripe, saveAdminSecurity, saveFeatures,
  saveMembership, saveSiteValue, saveStripe,
};

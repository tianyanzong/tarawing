'use strict';

/** The single admin-editable site settings blob. */
async function getSiteValue(database) {
  const row = await database.one("SELECT value FROM settings WHERE key='site'");
  return row?.value || {};
}

function saveSiteValue(database, value, at) {
  return database.run(
    "INSERT INTO settings (key,value,updated_at) VALUES ('site',$1,$2) ON CONFLICT (key) DO UPDATE SET value=$1, updated_at=$2",
    [JSON.stringify(value), at],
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

module.exports = {
  getAdminSecurity, getFeatures, getMembership, getSiteValue, getStripe, saveAdminSecurity, saveFeatures,
  saveMembership, saveSiteValue, saveStripe,
};

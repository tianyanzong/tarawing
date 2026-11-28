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

module.exports = { getSiteValue, saveSiteValue };

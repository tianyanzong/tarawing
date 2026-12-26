'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
serverRequire('dotenv').config({ quiet: true });

// A changed default price reaches a site that was set up before, once, and never undoes an admin.
const assert = require('node:assert/strict');
const test = require('node:test');
const { useServiceDatabase } = require('./support/serviceDatabase');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;

dbTest('the prices of 2026-12-27 reach an older site once', { timeout: 120000 }, async (t) => {
  const { db } = await useServiceDatabase(t, connectionString);
  const { seedSettings } = serverRequire('./db/seed/settings');
  const pricing = async () => (await db.one("SELECT value FROM settings WHERE key='site'")).value.pricing;
  const change = async (edit) => {
    const { value } = await db.one("SELECT value FROM settings WHERE key='site'");
    edit(value);
    await db.run("UPDATE settings SET value=$1 WHERE key='site'", [JSON.stringify(value)]);
  };

  const NEW = {
    ...Object.fromEntries(['tarot', 'spreads', 'astrology', 'transit', 'synastry'].map((name) => [name, { detail: 900, deepInsights: 2900 }])),
    forecast: { detail: 1900, deepInsights: 3900 },
    relationship: { detail: 1900, deepInsights: 3900 },
    personal: { detail: 0, deepInsights: 8900 },
  };
  await seedSettings(db);
  assert.deepEqual(await pricing(), NEW);

  // An admin of a new site makes one free: the next start leaves it.
  await change((value) => { value.pricing.forecast.detail = 0; });
  await seedSettings(db);
  assert.equal((await pricing()).forecast.detail, 0);

  // A site set up before: the old defaults become the new prices, anything an admin chose stays.
  await change((value) => {
    delete value.priceSeedVersion;
    value.pricing = {
      tarot: { detail: 299, deepInsights: 499 }, spreads: { detail: 399, deepInsights: 599 }, astrology: { detail: 599, deepInsights: 999 },
      transit: { detail: 599, deepInsights: 999 }, synastry: { detail: 599, deepInsights: 999 }, personal: { detail: 0, deepInsights: 4900 },
      forecast: { detail: 0, deepInsights: 3100 }, relationship: { detail: 450, deepInsights: 2900 },
    };
  });
  await seedSettings(db);
  const after = await pricing();
  assert.deepEqual(after, {
    ...NEW, forecast: { detail: 1900, deepInsights: 3100 }, relationship: { detail: 450, deepInsights: 3900 },
  });

  // Then never again, also after an admin saved the settings.
  const { getAdminSettings, updateSettings } = serverRequire('./services/settingsService');
  const { version } = await getAdminSettings();
  await updateSettings({ version, pricing: { ...after, forecast: { detail: 0, deepInsights: 3100 } } }, null);
  await seedSettings(db);
  assert.equal((await pricing()).forecast.detail, 0);
});

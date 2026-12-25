'use strict';
// The site settings kept for a moment, for pages that only show them.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
process.env.JWT_SECRET ||= 'test-secret-that-is-long-enough-for-the-check';

const assert = require('node:assert/strict');
const test = require('node:test');
const { db } = serverRequire('./db');
const { forgetSiteSettings, recentSiteSettings } = serverRequire('./services/siteSettingsCache');

const row = (name) => ({ value: { name } });

test('settings are read again after ten seconds, and at once after a save', async (t) => {
  forgetSiteSettings();
  t.mock.timers.enable({ apis: ['Date'] });
  let reads = 0;
  t.mock.method(db, 'one', async () => { reads += 1; return row(`read ${reads}`); });

  const together = await Promise.all([recentSiteSettings(), recentSiteSettings()]);
  assert.deepEqual(together.map((site) => site.name), ['read 1', 'read 1']);
  t.mock.timers.tick(9_999);
  assert.equal((await recentSiteSettings()).name, 'read 1');
  t.mock.timers.tick(1);
  assert.equal((await recentSiteSettings()).name, 'read 2');
  forgetSiteSettings();
  assert.equal((await recentSiteSettings()).name, 'read 3');
});

test('a failed read is not kept', async (t) => {
  forgetSiteSettings();
  let broken = true;
  t.mock.method(db, 'one', async () => { if (broken) throw new Error('no database'); return row('back'); });
  await assert.rejects(recentSiteSettings(), /no database/);
  broken = false;
  assert.equal((await recentSiteSettings()).name, 'back');
});

test('a read that began before a save does not stay', async (t) => {
  forgetSiteSettings();
  const answers = [];
  t.mock.method(db, 'one', () => new Promise((resolve) => { answers.push(resolve); }));
  const before = recentSiteSettings();
  forgetSiteSettings();
  const after = recentSiteSettings();
  answers[1](row('new'));
  answers[0](row('old'));
  assert.equal((await before).name, 'old');
  assert.equal((await after).name, 'new');
  assert.equal((await recentSiteSettings()).name, 'new');
});

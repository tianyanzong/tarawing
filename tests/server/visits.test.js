'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);

// A page view keeps only a route, a referrer host, a device class and a day-bound id.
const assert = require('node:assert/strict');
const test = require('node:test');
const {
  deviceOf, isBot, normalizePath, referrerHost, shiftDay, visitorId,
} = serverRequire('./domain/visits');

test('paths are counted by route, never by the id or token in the address', () => {
  assert.equal(normalizePath('/'), '/');
  assert.equal(normalizePath('/tarot?deck=tarot#top'), '/tarot');
  assert.equal(normalizePath('/readings/rd_0123456789abcdef0123'), '/readings/:id');
  assert.equal(normalizePath('/share/abcdefghijklmnopqrstuvwxyz'), '/share/:key');
  assert.equal(normalizePath('/library/abc123def456ghi789jkl0'), '/library/:id');
  assert.equal(normalizePath('/library/major-arcana-briefly'), '/library/major-arcana-briefly');
});

test('admin, api and malformed paths are not recorded', () => {
  for (const path of ['/admin', '/admin/users', '/api/readings', 'tarot', '//evil', '/a b', `/${'x'.repeat(250)}`, '', null]) {
    assert.equal(normalizePath(path), null, String(path));
  }
});

test('only the referring host is kept, and not the site itself', () => {
  assert.equal(referrerHost('https://www.Example.org/a?b=1', 'tarawing.com'), 'example.org');
  assert.equal(referrerHost('https://tarawing.com/faq', 'tarawing.com:443'), null);
  assert.equal(referrerHost('not a url', 'tarawing.com'), null);
  assert.equal(referrerHost('', 'tarawing.com'), null);
});

test('bots are recognised and devices are only a class', () => {
  assert.equal(isBot('Mozilla/5.0 (compatible; Googlebot/2.1)'), true);
  assert.equal(isBot(''), true);
  assert.equal(isBot('Mozilla/5.0 (Windows NT 10.0) Chrome/126.0 Safari/537.36'), false);
  assert.equal(deviceOf('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Mobile/15E148'), 'mobile');
  assert.equal(deviceOf('Mozilla/5.0 (iPad; CPU OS 17_0) AppleWebKit'), 'tablet');
  assert.equal(deviceOf('Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Safari'), 'mobile');
  assert.equal(deviceOf('Mozilla/5.0 (Windows NT 10.0) Chrome/126.0'), 'desktop');
});

test('the visitor id is stable within a day and cannot be followed across days', () => {
  const same = visitorId('secret', '2026-12-06', '203.0.113.7', 'UA');
  assert.equal(same, visitorId('secret', '2026-12-06', '203.0.113.7', 'UA'));
  assert.match(same, /^[0-9a-f]{16}$/);
  assert.notEqual(same, visitorId('secret', '2026-12-07', '203.0.113.7', 'UA'));
  assert.notEqual(same, visitorId('secret', '2026-12-06', '203.0.113.8', 'UA'));
  assert.ok(!same.includes('203'));
});

test('days are shifted in UTC', () => {
  assert.equal(shiftDay('2026-12-06', -6), '2026-11-30');
  assert.equal(shiftDay('2026-03-01', -1), '2026-02-28');
});

'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const test = require('node:test');
const assert = require('node:assert/strict');
const { S } = serverRequire('./schemas');

const natal = (fields) => S.createReading.safeParse({
  type: 'astrology_natal', birthDate: '1992-04-18', ...fields,
});

function assertRejected(field, values) {
  for (const value of values) {
    const result = natal({ [field]: value });
    assert.equal(result.success, false, `${field}=${JSON.stringify(value)} was accepted`);
    assert.equal(result.error.issues[0].path[0], field);
  }
}

test('accepts well-formed birth data at the edges of each range', () => {
  for (const fields of [
    {},
    { birthDate: '2000-02-29' },
    { birthTime: '00:00' },
    { birthTime: '23:59' },
    { timezoneOffsetMinutes: -720 },
    { timezoneOffsetMinutes: 345 },
    { timezoneOffsetMinutes: 840 },
  ]) {
    assert.equal(natal(fields).success, true, JSON.stringify(fields));
  }
});

test('rejects birth dates that are not real YYYY-MM-DD calendar dates', () => {
  assertRejected('birthDate', ['abc', '1992-4-18', '18-04-1992', '1992-13-01', '1992-02-30', '1900-02-29', '']);
});

// Far years make one calculation run for minutes, stopping the whole server.
test('keeps every chart date between 1800 and 2200', () => {
  for (const birthDate of ['1800-01-01', '2200-12-31']) {
    assert.equal(natal({ birthDate }).success, true, birthDate);
  }
  const outside = ['0100-05-17', '1799-12-31', '2201-01-01', '9999-12-31'];
  assertRejected('birthDate', outside);
  assertRejected('transitDate', outside);
  for (const birthDate of outside) {
    const result = S.createReading.safeParse({
      type: 'astrology_synastry', birthDate: '1992-04-18', partner: { birthDate },
    });
    assert.equal(result.success, false, `partner born ${birthDate} was accepted`);
  }
});

test('rejects birth times that are not 24-hour HH:mm', () => {
  assertRejected('birthTime', ['zz', '24:00', '12:60', '8:30', '12:30pm']);
});

test('rejects timezone offsets outside real-world UTC offsets', () => {
  assertRejected('timezoneOffsetMinutes', [-721, 841, 90.5, 1e12]);
});

test('accepts an optional 64-character lowercase hex gesture digest', () => {
  const parsed = S.createReading.parse({ type: 'tarot', entropy: '0123456789abcdef'.repeat(4) });
  assert.equal(parsed.entropy, '0123456789abcdef'.repeat(4));
  for (const entropy of ['', 'a'.repeat(63), 'a'.repeat(65), 'A'.repeat(64), 'g'.repeat(64), 42, null]) {
    const result = S.createReading.safeParse({ type: 'tarot', entropy });
    assert.equal(result.success, false, `${JSON.stringify(entropy)} was accepted`);
    assert.equal(result.error.issues[0].path[0], 'entropy');
  }
});

test('card readings still need no birth data', () => {
  assert.equal(S.createReading.safeParse({ type: 'tarot' }).success, true);
});

test('accepts an optional IANA time zone name', () => {
  assert.equal(natal({ timeZone: 'Asia/Shanghai' }).success, true);
  assertRejected('timeZone', ['Mars/Olympus', '', 'x'.repeat(80)]);
});

test('accepts transit and synastry fields and checks the partner as strictly', () => {
  const transit = S.createReading.safeParse({
    type: 'astrology_transit', birthDate: '1992-04-18', transitDate: '2026-11-28', transitTime: '09:00',
  });
  assert.equal(transit.success, true);
  const partner = { birthDate: '1990-11-02', birthTime: '17:45', latitude: 51.5, longitude: -0.1, name: 'Ben' };
  const synastry = (extra) => S.createReading.safeParse({
    type: 'astrology_synastry', birthDate: '1992-04-18', name: 'Ada', partner: { ...partner, ...extra },
  });
  assert.equal(synastry({}).success, true);
  for (const bad of [
    { birthDate: undefined }, { birthDate: '1990-02-30' }, { birthTime: '25:00' }, { latitude: 91 },
    { timeZone: 'Mars/Olympus' }, { name: 'x'.repeat(41) },
  ]) assert.equal(synastry(bad).success, false, JSON.stringify(bad));
  assert.equal(S.createReading.safeParse({ type: 'astrology_transit', birthDate: '1992-04-18', transitDate: 'soon' }).success, false);
});

test('settings saved with only the original price categories stay valid', () => {
  const price = { detail: 100, deepInsights: 200 };
  const original = { tarot: price, astrology: price, spreads: price };
  assert.equal(S.siteSettings.safeParse({ pricing: original }).success, true);
  assert.equal(S.siteSettings.safeParse({ pricing: { ...original, transit: price, synastry: price } }).success, true);
  assert.equal(S.siteSettings.safeParse({ pricing: { ...original, transit: { detail: -1, deepInsights: 1 } } }).success, false);
});

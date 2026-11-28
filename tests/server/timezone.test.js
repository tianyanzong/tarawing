'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const test = require('node:test');
const assert = require('node:assert/strict');
const { isValidTimeZone, resolveBirthInstant } = serverRequire('./domain/astrology/timezone');

const at = (birthDate, birthTime, extra) => resolveBirthInstant({ birthDate, birthTime, ...extra });

test('detects the zone from the birthplace and applies the daylight saving of that date', () => {
  const sydney = { latitude: -33.8688, longitude: 151.2093 };
  const summer = at('1992-01-15', '12:00', sydney);
  assert.deepEqual(summer.time, { timeZone: 'Australia/Sydney', offsetMinutes: 660, source: 'birthplace' });
  assert.equal(summer.utcDate.toISOString(), '1992-01-15T01:00:00.000Z');
  assert.equal(at('1992-07-15', '12:00', sydney).time.offsetMinutes, 600);
  // China observed daylight saving from 1986 to 1991.
  assert.equal(at('1988-07-15', '12:00', { latitude: 31.23, longitude: 121.47 }).time.offsetMinutes, 540);
  assert.equal(at('1995-07-15', '12:00', { latitude: 31.23, longitude: 121.47 }).time.offsetMinutes, 480);
});

test('a chosen zone beats the birthplace, and a manual offset beats both', () => {
  const place = { latitude: -33.8688, longitude: 151.2093 };
  const chosen = at('1969-07-15', '12:00', { ...place, timeZone: 'Europe/London' });
  assert.deepEqual(chosen.time, { timeZone: 'Europe/London', offsetMinutes: 60, source: 'chosen' });
  const manual = at('1969-07-15', '12:00', { ...place, timeZone: 'Europe/London', timezoneOffsetMinutes: 345 });
  assert.deepEqual(manual.time, { timeZone: null, offsetMinutes: 345, source: 'manual' });
  assert.equal(manual.utcDate.toISOString(), '1969-07-15T06:15:00.000Z');
});

test('with nothing to go on it assumes UTC and says so', () => {
  const result = at('1992-04-18', '08:30', {});
  assert.deepEqual(result.time, { timeZone: null, offsetMinutes: 0, source: 'assumed_utc' });
  assert.match(result.caveats.join(' '), /UTC/);
});

test('a clock time skipped by daylight saving moves forward, with a warning', () => {
  const result = at('2024-03-10', '02:30', { timeZone: 'America/New_York' });
  assert.equal(result.utcDate.toISOString(), '2024-03-10T07:30:00.000Z');
  assert.match(result.caveats.join(' '), /did not exist/);
});

test('a clock time that happened twice uses the first, with a warning', () => {
  const result = at('2024-11-03', '01:30', { timeZone: 'America/New_York' });
  assert.equal(result.utcDate.toISOString(), '2024-11-03T05:30:00.000Z');
  assert.match(result.caveats.join(' '), /happened twice/);
  assert.deepEqual(at('2024-11-03', '03:30', { timeZone: 'America/New_York' }).caveats, []);
});

test('keeps the seconds of old local mean time', () => {
  const result = at('1850-06-01', '12:00', { timeZone: 'America/New_York' });
  assert.equal(result.utcDate.toISOString(), '1850-06-01T16:56:02.000Z');
});

test('recognises IANA zone names only', () => {
  for (const zone of ['Asia/Shanghai', 'UTC', 'America/Argentina/Buenos_Aires']) assert.ok(isValidTimeZone(zone), zone);
  for (const zone of ['', 'Mars/Olympus', 'GMT+99', 'Asia/Shanghai; DROP', null]) assert.ok(!isValidTimeZone(zone), String(zone));
});

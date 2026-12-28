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
  assert.deepEqual(summer.time, { timeZone: 'Australia/Sydney', offsetMinutes: 660, utcOffsetSeconds: 39600, source: 'birthplace' });
  assert.equal(summer.utcDate.toISOString(), '1992-01-15T01:00:00.000Z');
  assert.equal(at('1992-07-15', '12:00', sydney).time.offsetMinutes, 600);
  // China observed daylight saving from 1986 to 1991.
  assert.equal(at('1988-07-15', '12:00', { latitude: 31.23, longitude: 121.47 }).time.offsetMinutes, 540);
  assert.equal(at('1995-07-15', '12:00', { latitude: 31.23, longitude: 121.47 }).time.offsetMinutes, 480);
});

test('a chosen zone beats the birthplace, and a manual offset beats both', () => {
  const place = { latitude: -33.8688, longitude: 151.2093 };
  const chosen = at('1969-07-15', '12:00', { ...place, timeZone: 'Europe/London' });
  assert.deepEqual(chosen.time, { timeZone: 'Europe/London', offsetMinutes: 60, utcOffsetSeconds: 3600, source: 'chosen' });
  const manual = at('1969-07-15', '12:00', { ...place, timeZone: 'Europe/London', timezoneOffsetMinutes: 345 });
  assert.deepEqual(manual.time, { timeZone: null, offsetMinutes: 345, utcOffsetSeconds: 20700, source: 'manual' });
  assert.equal(manual.utcDate.toISOString(), '1969-07-15T06:15:00.000Z');
});

test('with nothing to go on it assumes UTC and says so', () => {
  const result = at('1992-04-18', '08:30', {});
  assert.deepEqual(result.time, { timeZone: null, offsetMinutes: 0, utcOffsetSeconds: 0, source: 'assumed_utc' });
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

// From the tz database compiled with its historical file (PACKRATDATA=backzone, 2026f).
test('countries that kept their own time before 1970 are not given a neighbour\'s', () => {
  const seconds = (timeZone, day) => at(day, '12:00', { timeZone }).time.utcOffsetSeconds;
  // The Netherlands ran 19 min 32 s ahead of Greenwich, plus an hour in summer.
  assert.equal(seconds('Europe/Amsterdam', '1935-07-01'), 4772);
  assert.equal(seconds('Europe/Amsterdam', '1935-01-15'), 1172);
  assert.equal(seconds('Europe/Amsterdam', '1942-07-01'), 7200);
  // Sweden had no summer time in the war.
  assert.equal(seconds('Europe/Stockholm', '1943-07-01'), 3600);
  assert.equal(seconds('Europe/Berlin', '1943-07-01'), 7200);
  // From 1970 on nothing changes.
  assert.equal(seconds('Europe/Amsterdam', '1985-07-01'), 7200);
  assert.equal(seconds('Europe/Stockholm', '2024-01-15'), 3600);
});

test('the offset before the first record of a zone is its local mean time', () => {
  assert.equal(at('1850-06-01', '12:00', { timeZone: 'Europe/Stockholm' }).time.utcOffsetSeconds, 4332);
});

test('a clock change known only to the historical records is flagged too', () => {
  // Dutch clocks went forward at 02:00 on 15 May 1935.
  const result = at('1935-05-15', '02:30', { timeZone: 'Europe/Amsterdam' });
  assert.match(result.caveats.join(' '), /did not exist/);
});

test('another name of a zone has the same history', () => {
  assert.equal(
    at('1960-07-01', '12:00', { timeZone: 'Iceland' }).utcDate.toISOString(),
    at('1960-07-01', '12:00', { timeZone: 'Atlantic/Reykjavik' }).utcDate.toISOString(),
  );
});

test('a birthplace on Xinjiang time asks which clock the record used', () => {
  const urumqi = { latitude: 43.825, longitude: 87.6 };
  const found = at('1990-01-15', '08:30', urumqi);
  assert.equal(found.time.timeZone, 'Asia/Urumqi');
  assert.match(found.caveats.join(' '), /Beijing time.*Asia\/Shanghai/);
  // The city search fills the zone in, so a chosen one is asked about as well.
  assert.match(at('1990-01-15', '08:30', { ...urumqi, timeZone: 'Asia/Urumqi' }).caveats.join(' '), /Beijing time/);
  assert.deepEqual(at('1990-01-15', '08:30', { ...urumqi, timeZone: 'Asia/Shanghai' }).caveats, []);
  assert.deepEqual(at('1990-01-15', '08:30', { ...urumqi, timezoneOffsetMinutes: 360 }).caveats, []);
  assert.deepEqual(at('1990-01-15', undefined, urumqi).caveats, []);
});

test('coordinates close to a zone with another clock are flagged, unless a zone was chosen', () => {
  // Birgunj in Nepal, on the border with India; 15 minutes apart since 1986.
  const border = { latitude: 27.01, longitude: 84.87 };
  const found = at('1990-01-15', '08:30', border);
  assert.match(found.caveats.join(' '), /close to a time zone border/);
  assert.match(found.caveats.join(' '), /Asia\/(Kolkata|Kathmandu)/);
  assert.deepEqual(at('1990-01-15', '08:30', { ...border, timeZone: 'Asia/Kathmandu' }).caveats, []);
  assert.deepEqual(at('1990-01-15', undefined, border).caveats, []);
  // Near another zone, but with the same time on that day: Basel, by France and Germany.
  assert.deepEqual(at('1995-01-15', '08:30', { latitude: 47.56, longitude: 7.59 }).caveats, []);
  assert.deepEqual(at('1995-01-15', '08:30', { latitude: 48.85, longitude: 2.35 }).caveats, []);
});

test('places at the poles and the date line do not break the search for a border', () => {
  for (const place of [[90, 0], [-90, 0], [0, 180], [0, -180], [71, 179.9]]) {
    assert.ok(at('1990-01-15', '08:30', { latitude: place[0], longitude: place[1] }).time.timeZone, place.join());
  }
});

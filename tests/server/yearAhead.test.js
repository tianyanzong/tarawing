'use strict';
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const assert = require('node:assert/strict');
const test = require('node:test');
const { planetLongitudes } = serverRequire('./domain/astrology/ephemeris');
const { computeYearChart, yearlyEvents } = serverRequire('./domain/astrology/yearAhead');

const DAY = 86400000;
const longitude = (body, iso) => planetLongitudes(new Date(`${iso}T12:00:00Z`), [body])[0].longitude;
const separation = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
const ANGLE = { conjunction: 0, sextile: 60, square: 90, trine: 120, opposition: 180 };
const BIRTH = { birthDate: '1990-06-15', birthTime: '08:30', latitude: -33.87, longitude: 151.21 };

test('finds the day a slow planet meets a birth position', () => {
  // A birth Sun placed exactly where Jupiter stands on 10 May 2027.
  const natal = { planets: [{ body: 'Sun', longitude: longitude('Jupiter', '2027-05-10'), house: null }], houses: null };
  const events = yearlyEvents(natal, new Date('2027-01-01T00:00:00Z'), { timeKnown: true });
  const hit = events.filter((e) => e.body === 'Jupiter' && e.type === 'conjunction' && e.point === 'Sun');
  assert.ok(hit.length >= 1);
  assert.ok(
    hit.some((e) => Math.abs(Date.parse(e.date) - Date.parse('2027-05-10')) <= DAY),
    hit.map((e) => e.date).join(),
  );
});

test('every contact is exact on its date and inside the year, in date order', () => {
  const year = computeYearChart({ ...BIRTH, transitDate: '2027-01-01' });
  assert.equal(year.kind, 'yearly');
  assert.equal(year.from, '2027-01-01');
  assert.equal(year.to, '2027-12-31');
  const contacts = year.events.filter((e) => e.type !== 'house');
  assert.ok(contacts.length > 10, `only ${contacts.length} contacts`);
  const natalAt = (point) => (
    year.natal.planets.find((p) => p.body === point)?.longitude
    ?? year.natal[point.toLowerCase()].longitude
  );
  for (const e of contacts) {
    assert.ok(e.date >= year.from && e.date <= year.to, e.date);
    const off = Math.abs(separation(longitude(e.body, e.date), natalAt(e.point)) - ANGLE[e.type]);
    assert.ok(off < 1, `${e.body} ${e.type} ${e.point} on ${e.date} is ${off.toFixed(2)} degrees off`);
  }
  assert.deepEqual(year.events.map((e) => e.date), year.events.map((e) => e.date).sort());
});

test('house changes are listed only when the houses are known', () => {
  const withPlace = computeYearChart({ ...BIRTH, transitDate: '2027-01-01' });
  const houses = withPlace.events.filter((e) => e.type === 'house');
  assert.ok(houses.every((e) => ['Jupiter', 'Saturn'].includes(e.body) && e.house >= 1 && e.house <= 12));
  const without = computeYearChart({ birthDate: '1990-06-15', transitDate: '2027-01-01' });
  assert.equal(without.events.filter((e) => e.type === 'house').length, 0);
});

test('without a birth time the Moon is left out', () => {
  const year = computeYearChart({ birthDate: '1990-06-15', transitDate: '2027-01-01' });
  assert.ok(year.events.every((e) => !['Moon', 'Ascendant', 'Midheaven'].includes(e.point)));
  assert.ok(year.caveats.some((c) => /birth time/i.test(c)));
});

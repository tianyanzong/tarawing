'use strict';
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const assert = require('node:assert/strict');
const test = require('node:test');
const { planetLongitudes } = serverRequire('./domain/astrology/ephemeris');
const { computeYearChart, pairTiming, yearlyEvents } = serverRequire('./domain/astrology/yearAhead');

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

test('a change of house is dated to the day the planet reaches the cusp', () => {
  const at = (body, ms) => planetLongitudes(new Date(ms), [body])[0].longitude;
  const behind = (value, cusp) => ((value - cusp + 540) % 360) - 180;
  let seen = 0;
  for (const transitDate of ['2024-01-01', '2025-01-01', '2026-01-01', '2027-01-01', '2028-01-01']) {
    const { natal, events } = computeYearChart({ ...BIRTH, transitDate });
    for (const event of events.filter((e) => e.type === 'house')) {
      // Going forward a house starts at its own cusp; going back it is entered over the next one.
      const cusp = natal.houses.cusps[event.retrograde ? event.house % 12 : event.house - 1].longitude;
      const start = Date.parse(event.date);
      // The search stops within a minute.
      const [first, last] = [behind(at(event.body, start - 60000), cusp), behind(at(event.body, start + DAY), cusp)];
      assert.ok(first * last <= 0, `${event.body} into ${event.house} on ${event.date}`);
      seen += 1;
    }
  }
  assert.ok(seen >= 5, `only ${seen} house changes`);
});

test('without a birth time the Moon is left out', () => {
  const year = computeYearChart({ birthDate: '1990-06-15', transitDate: '2027-01-01' });
  assert.ok(year.events.every((e) => !['Moon', 'Ascendant', 'Midheaven'].includes(e.point)));
  assert.ok(year.caveats.some((c) => /birth time/i.test(c)));
});

test('a year ahead is read from the table, without the slower library', () => {
  const Astronomy = serverRequire('astronomy-engine');
  const natal = (birthDate) => computeYearChart({ ...BIRTH, birthDate, transitDate: '2031-01-01' }).natal;
  const [first, second] = [natal('1990-06-15'), natal('1984-11-02')];
  const real = Astronomy.GeoVector;
  let asked = 0;
  Astronomy.GeoVector = (...args) => { asked += 1; return real(...args); };
  try {
    const timing = pairTiming({ first: { chart: first }, second: { chart: second } }, '2033-01-01', { first: true, second: true });
    assert.ok(timing.first.length > 0 && timing.second.length > 0);
    assert.ok([...timing.first, ...timing.second].every((event) => event.body !== 'Mars'), 'Mars is not part of a pair\'s timing');
  } finally { Astronomy.GeoVector = real; }
  assert.equal(asked, 0);
});

test('a contact is dated to the day it is exact, to the minute', () => {
  const { natal, events } = computeYearChart({ ...BIRTH, transitDate: '2027-01-01' });
  const natalAt = (point) => natal.planets.find((p) => p.body === point)?.longitude ?? natal[point.toLowerCase()].longitude;
  const short = (event, ms) => {
    const at = planetLongitudes(new Date(ms), [event.body])[0].longitude;
    return separation(at, natalAt(event.point)) - ANGLE[event.type];
  };
  for (const event of events.filter((e) => !['house', 'conjunction', 'opposition'].includes(e.type))) {
    const start = Date.parse(event.date);
    // The minute before midnight belongs to the day before.
    const [first, last] = [short(event, start - 60000), short(event, start + DAY)];
    assert.ok(first * last <= 0, `${event.body} ${event.type} ${event.point} on ${event.date}: ${first} ${last}`);
  }
});

test('dates are found from the birth positions as calculated, not from shortened ones', () => {
  const start = new Date('2027-01-01T00:00:00Z');
  for (const birthDate of ['1955-06-15', '1968-03-12', '1977-09-08', '1990-06-15']) {
    const { natal, events } = computeYearChart({ ...BIRTH, birthDate, transitDate: '2027-01-01' });
    const exact = new Map(planetLongitudes(new Date(natal.utcDate)).map((planet) => [planet.body, planet.longitude]));
    const planets = natal.planets.map((planet) => ({ ...planet, longitude: exact.get(planet.body) ?? planet.longitude }));
    assert.deepEqual(events, yearlyEvents({ ...natal, planets }, start, { timeKnown: true }), birthDate);
  }
});

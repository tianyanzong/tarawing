'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const test = require('node:test');
const assert = require('node:assert/strict');
const { norm360, signFromLongitude, zodiacPoint } = serverRequire('./domain/astrology/zodiac');
const { toUtcDate } = serverRequire('./domain/astrology/time');
const horizons = require('./fixtures/horizons-positions.json');
const { tablePosition } = serverRequire('./domain/astrology/ephemerisTable');
const { BODIES, chironMotion, planetLongitudes, planetMotions, skyFrame } = serverRequire('./domain/astrology/ephemeris');

// NASA JPL Horizons, geocentric (500@399) observer ecliptic longitude of date
// (quantity 31), retrieved 2026-11-28. Order matches BODIES.
const HORIZONS = {
  '1969-07-20T20:17:00Z': [117.9107302, 187.8737519, 115.8428987, 75.0374087, 242.7732832, 180.7462243, 38.0979955, 180.6900011, 236.0229075, 173.0071871],
  '1992-04-17T22:30:00Z': [28.1508926, 217.6451502, 1.7944786, 13.1092738, 346.1538273, 154.8870829, 317.1711501, 288.0092274, 288.9558317, 232.2198779],
  '2000-01-01T12:00:00Z': [280.3689092, 223.3237860, 271.8892699, 241.5657794, 327.9632921, 25.2530685, 40.3956366, 314.8091680, 303.1930007, 251.4547644],
  '2024-06-21T03:43:00Z': [90.2729246, 259.1357492, 98.0983163, 94.7798283, 38.8189221, 66.0449696, 349.3656695, 55.2499910, 359.8973605, 301.5826337],
};

const separation = (a, b) => Math.abs(norm360(a - b + 180) - 180);

test('lists the Sun through Pluto', () => {
  assert.deepEqual(BODIES, ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto']);
});

test('planet longitudes agree with JPL Horizons to within an arcsecond', () => {
  for (const [instant, expected] of Object.entries(HORIZONS)) {
    const planets = planetLongitudes(new Date(instant));
    assert.deepEqual(planets.map((planet) => planet.body), BODIES);
    planets.forEach((planet, index) => {
      const error = separation(planet.longitude, expected[index]);
      // Clocks differ from terrestrial time by less than a second of what Horizons assumes.
      assert.ok(error < (planet.body === 'Moon' ? 1.5 : 1) / 3600, `${planet.body} at ${instant}: off by ${(error * 3600).toFixed(2)}"`);
    });
  }
});

test('the table agrees with moments of 1800 to 2200 it was not built from', () => {
  assert.ok(horizons.julianDaysTT.length >= 35);
  for (const body of [...BODIES, 'Chiron']) {
    const errors = horizons.julianDaysTT.map((day, index) => (
      separation(tablePosition(body, day - 2451545).longitude, horizons.longitudes[body][index]) * 3600
    )).sort((a, b) => a - b);
    // Beside the Sun its gravity bends a planet's light by a second or so, too abruptly to follow exactly.
    assert.ok(errors.at(-1) < 1, `${body}: ${errors.at(-1).toFixed(3)}"`);
    assert.ok(errors[errors.length >> 1] < 0.01, `${body}: median ${errors[errors.length >> 1].toFixed(3)}"`);
  }
});

test('the table runs on without a jump from piece to piece, and its speed is the slope', () => {
  for (const body of [...BODIES, 'Chiron']) {
    for (let day = -73000; day < 73000; day += 1777) {
      // Every piece is 4, 8 or 16 days long and one starts at this day.
      const start = day - ((((day + 73057) % 16) + 16) % 16);
      const [before, after] = [tablePosition(body, start - 1e-6), tablePosition(body, start + 1e-6)];
      const step = norm360(after.longitude - before.longitude + 180) - 180;
      assert.ok(Math.abs(step - before.speed * 2e-6) * 3600 < 0.3, `${body} at ${start}: ${step * 3600}"`);
      const slope = (norm360(tablePosition(body, day + 0.01).longitude - tablePosition(body, day - 0.01).longitude + 180) - 180) / 0.02;
      assert.ok(Math.abs(slope - tablePosition(body, day).speed) < 0.002, `${body} at ${day}`);
    }
  }
});

test('every date a visitor can give is in the table, and dates beyond it still get positions', () => {
  const Astronomy = serverRequire('astronomy-engine');
  const real = Astronomy.GeoVector;
  let asked = 0;
  Astronomy.GeoVector = (...args) => { asked += 1; return real(...args); };
  try {
    // The first and last calendar days, by any clock, and a year ahead of the last.
    for (const date of ['1799-12-31T09:00:00Z', '2200-12-31T23:59:00Z', '2201-12-31T23:59:00Z']) planetMotions(new Date(date));
    assert.equal(asked, 0);
    const outside = planetMotions(new Date('2205-06-01T00:00:00Z'));
    assert.ok(asked > 0);
    assert.ok(outside.every(({ longitude, speed }) => Number.isFinite(longitude) && Number.isFinite(speed)));
  } finally { Astronomy.GeoVector = real; }
  // Both sources agree where the table ends.
  const vector = Astronomy.GeoVector('Pluto', new Date('2201-12-01T00:00:00Z'), true);
  const [{ longitude }] = planetLongitudes(new Date('2201-12-01T00:00:00Z'), ['Pluto']);
  assert.ok(separation(Astronomy.Ecliptic(vector).elon, longitude) < 40 / 3600);
  assert.equal(tablePosition('Sun', -80000), null);
});

test('speed tells the direction of motion', () => {
  const speed = (iso, body) => planetMotions(new Date(iso)).find((planet) => planet.body === body).speed;
  assert.ok(speed('2024-04-10T12:00:00Z', 'Mercury') < 0);
  assert.ok(Math.abs(speed('2024-01-03T00:00:00Z', 'Sun') - 1.019) < 0.002);
  assert.ok(speed('2024-01-03T00:00:00Z', 'Moon') > 11);
});

test('sky frame gives sidereal time and obliquity at J2000', () => {
  const { siderealDeg, obliquity } = skyFrame(new Date('2000-01-01T12:00:00Z'));
  // GMST at J2000.0 is 280.4606 degrees; nutation shifts it by under 0.01.
  assert.ok(separation(siderealDeg, 280.4606) < 0.01, String(siderealDeg));
  assert.ok(Math.abs(obliquity - 23.4377) < 0.002, String(obliquity));
});

test('local birth time is shifted to UTC, defaulting to noon', () => {
  assert.equal(
    toUtcDate({ birthDate: '1992-04-18', birthTime: '08:30', timezoneOffsetMinutes: 600 }).toISOString(),
    '1992-04-17T22:30:00.000Z',
  );
  assert.equal(toUtcDate({ birthDate: '2000-02-29' }).toISOString(), '2000-02-29T12:00:00.000Z');
});

test('longitudes map to signs without ever reporting 30 degrees in a sign', () => {
  assert.deepEqual(signFromLongitude(0), { sign: 'Aries', degreeInSign: 0 });
  assert.deepEqual(signFromLongitude(-0.5), { sign: 'Pisces', degreeInSign: 29.5 });
  assert.deepEqual(signFromLongitude(59.999), { sign: 'Taurus', degreeInSign: 29.99 });
});

test('a stored longitude keeps the precision it was calculated with, the shown degree stays short', () => {
  assert.deepEqual(zodiacPoint(123.4567891), { sign: 'Leo', degreeInSign: 3.45, longitude: 123.456789 });
  assert.deepEqual(zodiacPoint(359.99999999), { sign: 'Pisces', degreeInSign: 29.99, longitude: 359.999999 });
});

test('Chiron is known from 1800 to 2200 and not beyond the table', () => {
  for (const instant of ['1800-01-01T00:00:00Z', '1850-06-01T12:00:00Z', '2200-12-31T23:59:00Z']) {
    const { body, longitude, speed } = chironMotion(new Date(instant));
    assert.equal(body, 'Chiron');
    assert.ok(longitude >= 0 && longitude < 360, `${instant}: ${longitude}`);
    assert.ok(Math.abs(speed) < 0.25, `${instant}: ${speed}`);
  }
  assert.equal(chironMotion(new Date('1799-01-01T00:00:00Z')), null);
  assert.equal(chironMotion(new Date('2203-01-01T00:00:00Z')), null);
});

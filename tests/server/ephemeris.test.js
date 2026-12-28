'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const test = require('node:test');
const assert = require('node:assert/strict');
const { norm360, signFromLongitude, zodiacPoint } = serverRequire('./domain/astrology/zodiac');
const { toUtcDate } = serverRequire('./domain/astrology/time');
const { BODIES, planetLongitudes, skyFrame } = serverRequire('./domain/astrology/ephemeris');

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

test('planet longitudes agree with JPL Horizons to within 1.5 arcminutes', () => {
  for (const [instant, expected] of Object.entries(HORIZONS)) {
    const planets = planetLongitudes(new Date(instant));
    assert.deepEqual(planets.map((planet) => planet.body), BODIES);
    planets.forEach((planet, index) => {
      const error = separation(planet.longitude, expected[index]);
      assert.ok(error < 0.025, `${planet.body} at ${instant}: off by ${(error * 60).toFixed(2)}'`);
    });
  }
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

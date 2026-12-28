'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
// Terrestrial time minus UTC. The Moon moves half an arcsecond in each second of it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { DeltaT_EspenakMeeus } = serverRequire('astronomy-engine');
const { deltaTSeconds } = serverRequire('./domain/astrology/deltaT');
const { julianCenturiesTT, planetLongitudes } = serverRequire('./domain/astrology/ephemeris');
const { norm360 } = serverRequire('./domain/astrology/zodiac');

const DAY = 86400000;
const EPOCH = Date.UTC(2000, 0, 1, 12);
const at = (iso) => deltaTSeconds((Date.parse(iso) - EPOCH) / DAY, DeltaT_EspenakMeeus);

// NASA JPL Horizons, quantity 30 (TDB minus UT) and 31 (Moon, ecliptic longitude of date),
// at 00:00 UT, retrieved 2026-12-28.
const HORIZONS = {
  '1972-08-15': [43.183, 209.8381773],
  '1980-08-15': [51.183, 189.1450554],
  '1984-08-15': [54.183, 359.2766658],
  '1990-08-15': [57.183, 69.6885954],
  '1999-08-15': [64.183, 185.6854458],
  '2005-08-15': [64.183, 256.1950310],
  '2006-08-15': [65.183, 38.2191800],
  '2012-08-15': [67.183, 110.4034583],
  '2015-08-15': [68.183, 146.1054411],
  '2017-08-15': [69.183, 51.6820705],
  '2026-08-15': [69.183, 171.9150173],
};

test('since 1972 it follows the leap seconds, as JPL Horizons does', () => {
  for (const [day, [seconds]] of Object.entries(HORIZONS)) {
    assert.ok(Math.abs(at(`${day}T00:00:00Z`) - seconds) < 0.01, `${day}: ${at(`${day}T00:00:00Z`)}`);
  }
});

test('it never jumps: not at a leap second, nor where the table begins and ends', () => {
  for (const middle of ['1972-01-01', '2017-01-01', '2027-01-01', '2127-01-01']) {
    const start = Date.parse(middle) - 5 * DAY;
    for (let hour = 0; hour < 240; hour += 1) {
      const step = at(new Date(start + (hour + 1) * 3600000).toISOString()) - at(new Date(start + hour * 3600000).toISOString());
      assert.ok(Math.abs(step) < 0.1, `${middle} hour ${hour}: ${step}`);
    }
  }
});

test('chart times use it', () => {
  const instant = new Date('2026-08-15T00:00:00Z');
  const seconds = (julianCenturiesTT(instant) * 36525 - (instant - EPOCH) / DAY) * 86400;
  assert.ok(Math.abs(seconds - 69.184) < 0.01, String(seconds));
});

test('the Moon at a UTC instant agrees with JPL Horizons within 5 arcseconds', () => {
  for (const [day, [, expected]] of Object.entries(HORIZONS)) {
    const [{ longitude }] = planetLongitudes(new Date(`${day}T00:00:00Z`), ['Moon']);
    const error = Math.abs(norm360(longitude - expected + 180) - 180) * 3600;
    assert.ok(error < 5, `${day}: off by ${error.toFixed(1)}"`);
  }
});

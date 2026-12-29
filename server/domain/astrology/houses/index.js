'use strict';
const { chartAngles } = require('../angles');
const { norm360 } = require('../zodiac');
const { placidusCusps } = require('./placidus');
const { wholeSignCusps } = require('./wholeSign');

/**
 * Placidus houses, or whole-sign houses inside the polar circles, where some
 * ecliptic points never rise and Placidus is undefined. `houseSystemFallback`
 * says that this happened. Charts saved before that field existed name only
 * the system, which tells the same.
 */
function houseCusps(sky) {
  const angles = chartAngles(sky);
  if (Math.abs(sky.latitude) < 90 - sky.obliquity) {
    const cusps = placidusCusps(sky, angles);
    if (cusps) return { system: 'placidus', houseSystemFallback: false, cusps };
  }
  return { system: 'whole_sign', houseSystemFallback: true, cusps: wholeSignCusps(angles.ascendant) };
}

/** The house (1-12) whose span, from its cusp up to the next, holds the longitude. */
function houseOf(longitude, cusps) {
  const index = cusps.findIndex((cusp, i) => (
    norm360(longitude - cusp) < norm360(cusps[(i + 1) % 12] - cusp)
  ));
  return index + 1;
}

module.exports = { houseCusps, houseOf };

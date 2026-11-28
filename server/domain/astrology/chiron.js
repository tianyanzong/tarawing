'use strict';
// Chiron is not in the ephemeris library, so its longitude is interpolated from
// a NASA JPL Horizons table (data/chiron.json, one row every few days).
const { norm360 } = require('./zodiac');

const FIRST = Date.UTC(1900, 0, 1);
const END = Date.UTC(2101, 0, 1);
let table;

/** Apparent geocentric longitude of date, or null outside 1900-2100. */
function chironLongitude(date) {
  const ms = date.getTime();
  if (ms < FIRST || ms >= END) return null;
  // Loaded on first use; startup (the demo chart) triggers it, not a request.
  table ??= require('./data/chiron.json');
  const position = (ms / 86400000 + 2440587.5 - table.startJulianDay) / table.stepDays;
  const index = Math.floor(position);
  const f = position - index;
  const base = table.longitudes[index];
  // Four neighbouring rows, unwrapped so that 359° to 1° is a small step.
  const [a, b, c, d] = [-1, 0, 1, 2].map(
    (offset) => base + (norm360(table.longitudes[index + offset] - base + 180) - 180),
  );
  // Cubic (Lagrange) interpolation through the rows at -1, 0, 1 and 2.
  return norm360(
    (-a * f * (f - 1) * (f - 2)) / 6
    + (b * (f + 1) * (f - 1) * (f - 2)) / 2
    - (c * (f + 1) * f * (f - 2)) / 2
    + (d * (f + 1) * f * (f - 1)) / 6,
  );
}

module.exports = { chironLongitude };

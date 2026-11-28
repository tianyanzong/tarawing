'use strict';
const { norm360 } = require('./zodiac');

/**
 * Mean ascending (north) node of the Moon's orbit, in degrees (Meeus,
 * "Astronomical Algorithms", ch. 47). `T` is Julian centuries of terrestrial
 * time since J2000.
 */
function meanNodeLongitude(T) {
  return norm360(125.0445479 - 1934.1362891 * T + 0.0020754 * T ** 2 + T ** 3 / 467441 - T ** 4 / 60616000);
}

module.exports = { meanNodeLongitude };

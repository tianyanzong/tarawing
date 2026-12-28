'use strict';
const { julianCenturiesTT, moonState, nutationDeg } = require('./ephemeris');
const { norm360 } = require('./zodiac');

const RAD = Math.PI / 180;

/** Mean ascending node on the mean equinox (Meeus, "Astronomical Algorithms", ch. 47). */
const meanNode = (T) => (
  125.0445479 - 1934.1362891 * T + 0.0020754 * T ** 2 + T ** 3 / 467441 - T ** 4 / 60616000
);

/** Where the Moon's path at this moment, taken as an orbit, crosses the ecliptic going north. */
function trueNode(date) {
  const { x, y, z, vx, vy, vz } = moonState(date);
  // The orbit's pole is position x velocity; the node lies a quarter turn from it.
  return Math.atan2(y * vz - z * vy, -(z * vx - x * vz)) / RAD;
}

/**
 * Both ascending (north) nodes of the Moon, in degrees on the true equinox of
 * date like every other longitude. The south node is opposite.
 */
function lunarNodes(date) {
  return {
    mean: norm360(meanNode(julianCenturiesTT(date)) + nutationDeg(date)),
    true: norm360(trueNode(date)),
  };
}

module.exports = { lunarNodes };

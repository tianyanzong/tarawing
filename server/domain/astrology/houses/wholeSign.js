'use strict';
const { norm360 } = require('../zodiac');

/** Each house is one whole sign, starting with the sign of the Ascendant. */
function wholeSignCusps(ascendant) {
  const first = Math.floor(norm360(ascendant) / 30) * 30;
  return Array.from({ length: 12 }, (_, index) => (first + index * 30) % 360);
}

module.exports = { wholeSignCusps };

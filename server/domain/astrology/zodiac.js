'use strict';

const ZODIAC = [
  'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
  'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
];

const norm360 = (degrees) => ((degrees % 360) + 360) % 360;

// Truncate rather than round, so 29.999° never reads as 30° of the same sign.
const twoDecimals = (value) => Math.floor(value * 100 + 1e-7) / 100;

function signFromLongitude(longitude) {
  const normalized = norm360(longitude);
  const index = Math.floor(normalized / 30);
  return { sign: ZODIAC[index], degreeInSign: twoDecimals(normalized - index * 30) };
}

/** A longitude as it is stored: sign, degree within it, and the full value. */
function zodiacPoint(longitude) {
  return { ...signFromLongitude(longitude), longitude: twoDecimals(norm360(longitude)) };
}

module.exports = { ZODIAC, norm360, signFromLongitude, twoDecimals, zodiacPoint };

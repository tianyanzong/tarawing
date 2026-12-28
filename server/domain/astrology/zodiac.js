'use strict';

const ZODIAC = [
  'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
  'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
];

const norm360 = (degrees) => ((degrees % 360) + 360) % 360;

// Truncate rather than round, so 29.999° never reads as 30° of the same sign.
const truncated = (value, decimals) => Math.floor(value * 10 ** decimals + 1e-7) / 10 ** decimals;

function signFromLongitude(longitude) {
  const normalized = norm360(longitude);
  const index = Math.floor(normalized / 30);
  return { sign: ZODIAC[index], degreeInSign: truncated(normalized - index * 30, 2) };
}

/**
 * A longitude as it is stored: sign, degree within it as shown, and the full value,
 * which later calculations start from and so keeps six decimals.
 */
function zodiacPoint(longitude) {
  return { ...signFromLongitude(longitude), longitude: truncated(norm360(longitude), 6) };
}

module.exports = { norm360, signFromLongitude, zodiacPoint };

'use strict';
const { chartAngles } = require('./angles');
const { findAspects } = require('./aspects');
const { planetLongitudes, skyFrame } = require('./ephemeris');
const { houseCusps, houseOf } = require('./houses');
const { toUtcDate } = require('./time');
const { norm360, zodiacPoint } = require('./zodiac');

const NO_TIME = 'No birth time given — positions are for noon. The Moon moves about 13° a day, and the Ascendant, Midheaven and houses need an exact time.';
const NO_PLACE = 'No birth location given — the Ascendant, Midheaven and houses need a latitude and longitude.';
const POLAR = 'Placidus houses are undefined inside the polar circles, so this chart uses whole-sign houses.';

/** Angles and houses depend on the exact time and place; null without both. */
function localSky(utcDate, input) {
  const { birthTime, latitude, longitude } = input;
  if (!birthTime || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  const { siderealDeg, obliquity } = skyFrame(utcDate);
  // East longitude is positive.
  const sky = { ramc: norm360(siderealDeg + longitude), latitude, obliquity };
  return { ...chartAngles(sky), ...houseCusps(sky) };
}

/**
 * @param {object} input
 * @param {string} input.birthDate   'YYYY-MM-DD'
 * @param {string} [input.birthTime] 'HH:mm'; planets assume noon without it
 * @param {number} [input.latitude]
 * @param {number} [input.longitude]
 * @param {number} [input.timezoneOffsetMinutes] minutes EAST of UTC; defaults to 0
 */
function computeNatalChart(input) {
  const utcDate = toUtcDate(input);
  const positions = planetLongitudes(utcDate);
  const sky = localSky(utcDate, input);
  const planets = positions.map(({ body, longitude }) => ({
    body,
    ...zodiacPoint(longitude),
    house: sky ? houseOf(longitude, sky.cusps) : null,
  }));

  const caveats = [];
  if (!input.birthTime) caveats.push(NO_TIME);
  if (!Number.isFinite(input.latitude) || !Number.isFinite(input.longitude)) caveats.push(NO_PLACE);
  if (sky?.system === 'whole_sign') caveats.push(POLAR);

  const moon = zodiacPoint(positions[1].longitude);
  if (!input.birthTime) moon.precisionNote = 'Assumes noon; the Moon may be in the neighbouring sign.';

  return {
    utcDate: utcDate.toISOString(),
    sun: zodiacPoint(positions[0].longitude),
    moon,
    ascendant: sky ? zodiacPoint(sky.ascendant) : null,
    midheaven: sky ? zodiacPoint(sky.midheaven) : null,
    planets,
    houses: sky ? {
      system: sky.system,
      cusps: sky.cusps.map((cusp, index) => ({ house: index + 1, ...zodiacPoint(cusp) })),
    } : null,
    aspects: findAspects(positions),
    caveats,
  };
}

module.exports = { computeNatalChart };

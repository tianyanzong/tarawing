'use strict';
const { chartAngles } = require('./angles');
const { findAspects } = require('./aspects');
const { chironLongitude } = require('./chiron');
const { isRetrograde, planetLongitudes, skyFrame } = require('./ephemeris');
const { houseCusps, houseOf } = require('./houses');
const { lunarNodes } = require('./lunarNode');
const { resolveBirthInstant } = require('./timezone');
const { norm360, zodiacPoint } = require('./zodiac');

const NO_TIME = 'No birth time given — positions are for noon. The Moon moves about 13° a day, and the Ascendant, Midheaven and houses need an exact time.';
const NO_PLACE = 'No birth location given — the Ascendant, Midheaven and houses need a latitude and longitude.';
const POLAR = 'Placidus houses are undefined inside the polar circles, so this chart uses whole-sign houses.';
const NO_CHIRON = 'Chiron is only available for 1900 to 2100, so it is left out.';
const NODE = 'North Node';
const DAY = 86400000;

/** Chiron with its direction of motion, or null outside its table. */
function chironPoint(utcDate) {
  const longitude = chironLongitude(utcDate);
  if (longitude === null) return null;
  // At the end of the table, compare with the day before instead.
  const later = chironLongitude(new Date(utcDate.getTime() + DAY));
  const change = later === null
    ? longitude - chironLongitude(new Date(utcDate.getTime() - DAY))
    : later - longitude;
  return { body: 'Chiron', longitude, retrograde: norm360(change + 180) < 180 };
}

/** Every body of the chart: the planets, Chiron when known, and the mean node. */
function chartBodies(utcDate) {
  const planets = planetLongitudes(utcDate).map((planet) => ({
    ...planet, retrograde: isRetrograde(planet.body, utcDate),
  }));
  const chiron = chironPoint(utcDate);
  // The mean node always moves backwards.
  const node = { body: NODE, longitude: lunarNodes(utcDate).mean, retrograde: true };
  return [...planets, ...(chiron ? [chiron] : []), node];
}

/** The mean node of the planet list with its opposite, and the true node for comparison. */
function nodePoints(utcDate) {
  const nodes = lunarNodes(utcDate);
  return {
    type: 'mean',
    north: zodiacPoint(nodes.mean),
    south: zodiacPoint(nodes.mean + 180),
    trueNorth: zodiacPoint(nodes.true),
  };
}

/** Bodies as stored, each in its house when cusps are known. */
function placeBodies(bodies, cusps) {
  return bodies.map(({ body, longitude, retrograde }) => ({
    body,
    ...zodiacPoint(longitude),
    house: cusps ? houseOf(longitude, cusps) : null,
    retrograde,
  }));
}

/** The points of a chart that take part in aspects: bodies (not the node) and angles. */
function aspectPoints({ planets, ascendant, midheaven }) {
  const angles = [['Ascendant', ascendant], ['Midheaven', midheaven]]
    .filter(([, point]) => point)
    .map(([body, point]) => ({ body, longitude: point.longitude ?? point, isAngle: true }));
  return [...planets.filter((point) => point.body !== NODE), ...angles];
}

/** The birth fields of a request, ignoring anything else sent with them. */
function pickBirth({ birthDate, birthTime, latitude, longitude, timeZone, timezoneOffsetMinutes }) {
  return { birthDate, birthTime, latitude, longitude, timeZone, timezoneOffsetMinutes };
}

/** Angles and houses for a place, or null without coordinates. */
function localSky(utcDate, place) {
  const { latitude, longitude } = place || {};
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  const { siderealDeg, obliquity } = skyFrame(utcDate);
  // East longitude is positive.
  const sky = { ramc: norm360(siderealDeg + longitude), latitude, obliquity };
  return { ...chartAngles(sky), ...houseCusps(sky) };
}

/**
 * The whole chart of one instant. Pass no `place` when the instant or the
 * location is not exact enough for angles and houses.
 */
function chartAt(utcDate, place) {
  const bodies = chartBodies(utcDate);
  const sky = localSky(utcDate, place);
  return {
    utcDate: utcDate.toISOString(),
    sun: zodiacPoint(bodies[0].longitude),
    moon: zodiacPoint(bodies[1].longitude),
    ascendant: sky ? zodiacPoint(sky.ascendant) : null,
    midheaven: sky ? zodiacPoint(sky.midheaven) : null,
    planets: placeBodies(bodies, sky?.cusps),
    nodes: nodePoints(utcDate),
    houses: sky ? {
      system: sky.system,
      cusps: sky.cusps.map((cusp, index) => ({ house: index + 1, ...zodiacPoint(cusp) })),
    } : null,
    // The angles do not pair up with each other. Untruncated longitudes keep orbs exact.
    aspects: findAspects(
      aspectPoints({ planets: bodies, ascendant: sky?.ascendant, midheaven: sky?.midheaven }),
      (a, b) => a.isAngle && b.isAngle,
    ),
  };
}

/**
 * @param {object} input
 * @param {string} input.birthDate   'YYYY-MM-DD'
 * @param {string} [input.birthTime] 'HH:mm'; planets assume noon without it
 * @param {number} [input.latitude]
 * @param {number} [input.longitude]
 * @param {string} [input.timeZone]  IANA name; otherwise taken from the birthplace
 * @param {number} [input.timezoneOffsetMinutes] minutes EAST of UTC; overrides both
 */
function computeNatalChart(input) {
  const { utcDate, time, caveats: timeCaveats } = resolveBirthInstant(input);
  const chart = chartAt(utcDate, input.birthTime ? input : null);

  const caveats = [...timeCaveats];
  if (!input.birthTime) caveats.push(NO_TIME);
  if (!Number.isFinite(input.latitude) || !Number.isFinite(input.longitude)) caveats.push(NO_PLACE);
  if (chart.houses?.system === 'whole_sign') caveats.push(POLAR);
  if (!chart.planets.some((planet) => planet.body === 'Chiron')) caveats.push(NO_CHIRON);

  if (!input.birthTime) chart.moon.precisionNote = 'Assumes noon; the Moon may be in the neighbouring sign.';

  return { ...chart, time, caveats };
}

module.exports = {
  aspectPoints, chartAt, chartBodies, computeNatalChart, pickBirth, placeBodies,
};

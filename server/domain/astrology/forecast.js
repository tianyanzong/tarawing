'use strict';
// Techniques that move a birth chart through time.
const { crossAspects } = require('./aspects');
const { aspectPoints, chartAt, chartBodies, placeBodies } = require('./chart');
const { planetLongitudes } = require('./ephemeris');
const { norm360 } = require('./zodiac');

const DAY = 86400000;
const TROPICAL_YEAR_DAYS = 365.24219;
// Progressed bodies move slowly, so only near-exact contacts count.
const PROGRESSION_ORBS = { conjunction: 1, sextile: 1, square: 1, trine: 1, opposition: 1 };
// How far apart the search samples, and a little more than one orbit.
const RETURNS = { Sun: { step: 5, window: 367 }, Moon: { step: 1, window: 28.5 } };

/**
 * Secondary progressions ("a day for a year"): the sky as many days after birth
 * as the person has lived years, read against the birth chart. Null before the
 * birth.
 */
function secondaryProgressions(natal, asOf) {
  const born = Date.parse(natal.utcDate);
  const lived = asOf.getTime() - born;
  if (lived < 0) return null;
  const cusps = natal.houses?.cusps.map((cusp) => cusp.longitude);
  const planets = placeBodies(chartBodies(new Date(born + lived / TROPICAL_YEAR_DAYS)), cusps);
  return {
    asOf: asOf.toISOString(),
    age: Math.round((lived / (TROPICAL_YEAR_DAYS * DAY)) * 10) / 10,
    planets,
    aspects: crossAspects(aspectPoints({ planets }), aspectPoints(natal), PROGRESSION_ORBS),
  };
}

/** The latest instant at or before `asOf` when the body stood at `target`. */
function latestCrossing(body, target, asOf) {
  const { step, window } = RETURNS[body];
  const past = (ms) => norm360(planetLongitudes(new Date(ms), [body])[0].longitude - target + 180) - 180;
  let later = asOf.getTime();
  while (asOf.getTime() - later <= window * DAY) {
    const earlier = later - step * DAY;
    // Behind the target then ahead of it, not the jump on the far side.
    if (past(earlier) <= 0 && past(later) > 0 && past(later) - past(earlier) < 180) {
      let low = earlier;
      let high = later;
      while (high - low > 1000) {
        const middle = (low + high) / 2;
        if (past(middle) <= 0) low = middle; else high = middle;
      }
      return high;
    }
    later = earlier;
  }
  return null;
}

/**
 * The solar or lunar return in force on `asOf`: the chart for the latest moment
 * the Sun or Moon came back to its birth position, cast for `place`. Null
 * without an exact birth time and a place, or before the first return.
 */
function planetaryReturn(body, natal, place, asOf) {
  const { latitude, longitude } = place;
  // Houses exist only when the birth time and place were both given.
  if (!natal.houses || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  const born = new Date(natal.utcDate);
  const [{ longitude: target }] = planetLongitudes(born, [body]);
  const instant = latestCrossing(body, target, asOf);
  if (instant === null || instant <= born.getTime() + DAY) return null;
  return chartAt(new Date(instant), { latitude, longitude });
}

module.exports = { PROGRESSION_ORBS, planetaryReturn, secondaryProgressions };

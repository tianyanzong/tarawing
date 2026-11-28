'use strict';
// The only place that talks to the ephemeris library (MIT, no data files).
const Astronomy = require('astronomy-engine');

const BODIES = [
  'Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto',
];

/**
 * Apparent geocentric longitude of each body on the true ecliptic and equinox
 * of date, which is what a tropical zodiac chart uses.
 */
function planetLongitudes(date) {
  return BODIES.map((body) => {
    const vector = Astronomy.GeoVector(Astronomy.Body[body], date, true);
    return { body, longitude: Astronomy.Ecliptic(vector).elon };
  });
}

/** Greenwich apparent sidereal time and true obliquity, both in degrees. */
function skyFrame(date) {
  const time = Astronomy.MakeTime(date);
  return {
    siderealDeg: Astronomy.SiderealTime(time) * 15,
    obliquity: Astronomy.e_tilt(time).tobl,
  };
}

module.exports = { BODIES, planetLongitudes, skyFrame };

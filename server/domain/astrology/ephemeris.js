'use strict';
// The only place that talks to the ephemeris library (MIT, no data files).
const Astronomy = require('astronomy-engine');
const { deltaTSeconds } = require('./deltaT');

// The library's own formula is about 6 s too high by 2026.
Astronomy.SetDeltaTFunction((days) => deltaTSeconds(days, Astronomy.DeltaT_EspenakMeeus));

const BODIES = [
  'Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto',
];

/**
 * Apparent geocentric longitude of each body on the true ecliptic and equinox
 * of date, which is what a tropical zodiac chart uses.
 */
function planetLongitudes(date, bodies = BODIES) {
  return bodies.map((body) => {
    const vector = Astronomy.GeoVector(Astronomy.Body[body], date, true);
    return { body, longitude: Astronomy.Ecliptic(vector).elon };
  });
}

const HOUR = 3600000;

/** True when the body's longitude is decreasing as seen from Earth. */
function isRetrograde(body, date) {
  const longitudeAt = (ms) => planetLongitudes(new Date(ms), [body])[0].longitude;
  const change = longitudeAt(date.getTime() + HOUR) - longitudeAt(date.getTime() - HOUR);
  return ((((change + 180) % 360) + 360) % 360) - 180 < 0;
}

/** Julian centuries of terrestrial time since J2000. */
const julianCenturiesTT = (date) => Astronomy.MakeTime(date).tt / 36525;

/** Greenwich apparent sidereal time and true obliquity, both in degrees. */
function skyFrame(date) {
  const time = Astronomy.MakeTime(date);
  return {
    siderealDeg: Astronomy.SiderealTime(time) * 15,
    obliquity: Astronomy.e_tilt(time).tobl,
  };
}

/** Nutation in longitude: from the mean to the true equinox of date, in degrees. */
const nutationDeg = (date) => Astronomy.e_tilt(Astronomy.MakeTime(date)).dpsi / 3600;

/** The Moon's position and velocity on the true ecliptic and equinox of date. */
function moonState(date) {
  const time = Astronomy.MakeTime(date);
  return Astronomy.RotateState(Astronomy.Rotation_EQJ_ECT(time), Astronomy.GeoMoonState(time));
}

module.exports = {
  BODIES, isRetrograde, julianCenturiesTT, moonState, nutationDeg, planetLongitudes, skyFrame,
};

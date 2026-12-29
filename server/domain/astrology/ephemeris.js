'use strict';
// Positions come from the JPL table. The ephemeris library (MIT, no data files) is used only
// here: for the Earth's rotation and tilt, the Moon's orbit, and dates beyond the table.
const Astronomy = require('astronomy-engine');
const { deltaTSeconds } = require('./deltaT');
const { tablePosition } = require('./ephemerisTable');
const { norm360 } = require('./zodiac');

// The library's own formula is about 6 s too high by 2026.
Astronomy.SetDeltaTFunction((days) => deltaTSeconds(days, Astronomy.DeltaT_EspenakMeeus));

const BODIES = [
  'Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto',
];

const HOUR = 3600000;

/** From the library, for dates the table does not hold: up to about 30 arcseconds off. */
const libraryLongitude = (body, date) => (
  Astronomy.Ecliptic(Astronomy.GeoVector(Astronomy.Body[body], date, true)).elon
);
function librarySpeed(body, date) {
  const [earlier, later] = [-HOUR, HOUR].map((shift) => libraryLongitude(body, new Date(date.getTime() + shift)));
  return (norm360(later - earlier + 180) - 180) * 12;
}

/**
 * Apparent geocentric longitude of each body on the true ecliptic and equinox
 * of date, which is what a tropical zodiac chart uses.
 */
function planetLongitudes(date, bodies = BODIES) {
  const { tt } = Astronomy.MakeTime(date);
  return bodies.map((body) => {
    const position = tablePosition(body, tt);
    return { body, longitude: position ? norm360(position.longitude) : libraryLongitude(body, date) };
  });
}

/** The same with the speed in degrees a day; a retrograde body has a negative one. */
function planetMotions(date) {
  const { tt } = Astronomy.MakeTime(date);
  return BODIES.map((body) => {
    const { longitude, speed } = tablePosition(body, tt)
      || { longitude: libraryLongitude(body, date), speed: librarySpeed(body, date) };
    return { body, longitude: norm360(longitude), speed };
  });
}

/** The same for Chiron, which only the table knows: null outside it. */
function chironMotion(date) {
  const position = tablePosition('Chiron', Astronomy.MakeTime(date).tt);
  return position && { body: 'Chiron', longitude: norm360(position.longitude), speed: position.speed };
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
  BODIES, chironMotion, julianCenturiesTT, moonState, nutationDeg, planetLongitudes, planetMotions, skyFrame,
};

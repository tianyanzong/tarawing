'use strict';
const { norm360 } = require('../zodiac');

const RAD = Math.PI / 180;
const MAX_ITERATIONS = 200;
const TOLERANCE = 1e-9;

// The intermediate cusps: where each stands, as a right-ascension distance from
// the Midheaven, given the ascensional difference `ad` of that point. The
// diurnal semi-arc is 90 + ad and the nocturnal one 90 - ad.
const INTERMEDIATE = {
  11: (ad) => (90 + ad) / 3,
  12: (ad) => (2 * (90 + ad)) / 3,
  2: (ad) => 180 - (2 * (90 - ad)) / 3,
  3: (ad) => 180 - (90 - ad) / 3,
};

/** Iterates until the ecliptic point stands at its share of its own semi-arc. */
function solveCusp(distance, { ramc, latitude, obliquity }) {
  let rightAscension = ramc + distance(0);
  for (let iteration = 0; iteration < MAX_ITERATIONS; iteration += 1) {
    const tanDeclination = Math.tan(obliquity * RAD) * Math.sin(rightAscension * RAD);
    const product = Math.tan(latitude * RAD) * tanDeclination;
    if (Math.abs(product) > 1) return null; // the point never rises or sets
    const next = ramc + distance(Math.asin(product) / RAD);
    const settled = Math.abs(next - rightAscension) < TOLERANCE;
    rightAscension = next;
    if (settled) {
      const theta = rightAscension * RAD;
      return norm360(Math.atan2(Math.sin(theta), Math.cos(theta) * Math.cos(obliquity * RAD)) / RAD);
    }
  }
  return null;
}

/** All twelve cusps, or null where Placidus has no solution. */
function placidusCusps(sky, { ascendant, midheaven }) {
  const known = { 1: ascendant, 10: midheaven };
  for (const [house, distance] of Object.entries(INTERMEDIATE)) {
    const longitude = solveCusp(distance, sky);
    if (longitude === null) return null;
    known[house] = longitude;
  }
  return Array.from({ length: 12 }, (_, index) => {
    const house = index + 1;
    if (house in known) return known[house];
    return norm360(known[((house + 5) % 12) + 1] + 180);
  });
}

module.exports = { placidusCusps };

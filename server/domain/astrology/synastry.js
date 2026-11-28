'use strict';
const { crossAspects } = require('./aspects');
const { aspectPoints, computeNatalChart, pickBirth } = require('./chart');
const { houseOf } = require('./houses');

const SYNASTRY_ORBS = { conjunction: 6, sextile: 4, square: 5, trine: 5, opposition: 6 };

/** Which of the host's houses each of the guest's bodies falls in. */
function overlay(guest, host) {
  if (!host.houses) return null;
  const cusps = host.houses.cusps.map((cusp) => cusp.longitude);
  return guest.planets.map(({ body, longitude }) => ({ body, house: houseOf(longitude, cusps) }));
}

/** Two birth charts compared. No score: nothing reliable would support one. */
function computeSynastryChart(input) {
  const first = { name: input.name || 'You', chart: computeNatalChart(pickBirth(input)) };
  const second = {
    name: input.partner.name || 'Partner',
    chart: computeNatalChart(pickBirth(input.partner)),
  };
  return {
    kind: 'synastry',
    first,
    second,
    aspects: crossAspects(aspectPoints(first.chart), aspectPoints(second.chart), SYNASTRY_ORBS),
    overlays: {
      firstInSecond: overlay(first.chart, second.chart),
      secondInFirst: overlay(second.chart, first.chart),
    },
    caveats: [first, second].flatMap(({ name, chart }) => chart.caveats.map((caveat) => `${name}: ${caveat}`)),
  };
}

module.exports = { SYNASTRY_ORBS, computeSynastryChart };

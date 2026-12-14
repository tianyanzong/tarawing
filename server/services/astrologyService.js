/**
 * server/services/astrologyService.js
 *
 * Entry point for natal charts. The calculation is in domain/astrology/:
 * planet positions (Sun through Pluto, accurate to about an arcminute) come
 * from the MIT-licensed astronomy-engine library; the Ascendant, Midheaven,
 * Placidus or whole-sign houses and major aspects are computed here.
 *
 * The Ascendant and houses are very sensitive to birth time (about 1° per four
 * minutes), so they are only reported when both time and place are given.
 */
'use strict';
const { computeNatalChart } = require('../domain/astrology/chart');
const { computeSynastryChart } = require('../domain/astrology/synastry');
const { computeTransitChart } = require('../domain/astrology/transit');
const { computeYearChart } = require('../domain/astrology/yearAhead');

module.exports = {
  computeNatalChart, computeSynastryChart, computeTransitChart, computeYearChart,
};

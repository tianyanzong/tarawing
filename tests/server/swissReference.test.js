'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
// Cross-check against another program: Swiss Ephemeris, via Astrodienst.
const test = require('node:test');
const assert = require('node:assert/strict');
const reference = require('./fixtures/swetest-charts.json');
const { chartAngles } = serverRequire('./domain/astrology/angles');
const { chironMotion, planetLongitudes, skyFrame } = serverRequire('./domain/astrology/ephemeris');
const { houseCusps } = serverRequire('./domain/astrology/houses');
const { lunarNodes } = serverRequire('./domain/astrology/lunarNode');
const { norm360 } = serverRequire('./domain/astrology/zodiac');

const ARCSECOND = 1 / 3600;
const close = (actual, expected, label, tolerance) => {
  const error = Math.abs(norm360(actual - expected + 180) - 180);
  assert.ok(error < tolerance * ARCSECOND, `${label}: ${actual} vs ${expected} (${(error * 3600).toFixed(1)}")`);
};

const skyFor = (chart) => {
  const { siderealDeg, obliquity } = skyFrame(new Date(chart.instant));
  return { ramc: norm360(siderealDeg + chart.longitude), latitude: chart.latitude, obliquity };
};

test('planets, both lunar nodes and Chiron agree with Swiss Ephemeris', () => {
  for (const chart of reference.charts) {
    const date = new Date(chart.instant);
    for (const { body, longitude } of planetLongitudes(date)) {
      close(longitude, chart.bodies[body], `${chart.name} ${body}`, 1);
    }
    const nodes = lunarNodes(date);
    close(nodes.mean, chart.bodies['mean Node'], `${chart.name} mean node`, 1);
    close(nodes.true, chart.bodies['true Node'], `${chart.name} true node`, 60);
    close(chironMotion(date).longitude, chart.bodies.Chiron, `${chart.name} Chiron`, 1);
  }
});

test('Ascendant and Midheaven agree with Swiss Ephemeris, including inside the polar circle', () => {
  for (const chart of reference.charts) {
    const { ascendant, midheaven } = chartAngles(skyFor(chart));
    close(ascendant, chart.ascendant, `${chart.name} Ascendant`, 1);
    close(midheaven, chart.midheaven, `${chart.name} Midheaven`, 1);
  }
});

test('Placidus cusps agree with Swiss Ephemeris', () => {
  const placidus = reference.charts.filter((chart) => !/polar/.test(chart.name));
  assert.equal(placidus.length, 5);
  for (const chart of placidus) {
    const { system, cusps } = houseCusps(skyFor(chart));
    assert.equal(system, 'placidus');
    cusps.forEach((cusp, index) => close(cusp, chart.houses[index], `${chart.name} house ${index + 1}`, 1));
  }
});

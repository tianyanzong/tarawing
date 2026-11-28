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
const { chironLongitude } = serverRequire('./domain/astrology/chiron');
const { julianCenturiesTT, planetLongitudes, skyFrame } = serverRequire('./domain/astrology/ephemeris');
const { houseCusps } = serverRequire('./domain/astrology/houses');
const { meanNodeLongitude } = serverRequire('./domain/astrology/lunarNode');
const { norm360 } = serverRequire('./domain/astrology/zodiac');

const TOLERANCE = 0.025; // degrees: 1.5 arcminutes
const close = (actual, expected, label) => {
  const error = Math.abs(norm360(actual - expected + 180) - 180);
  assert.ok(error < TOLERANCE, `${label}: ${actual} vs ${expected} (${(error * 60).toFixed(2)}')`);
};

const skyFor = (chart) => {
  const { siderealDeg, obliquity } = skyFrame(new Date(chart.instant));
  return { ramc: norm360(siderealDeg + chart.longitude), latitude: chart.latitude, obliquity };
};

test('planets, mean node and Chiron agree with Swiss Ephemeris', () => {
  for (const chart of reference.charts) {
    const date = new Date(chart.instant);
    for (const { body, longitude } of planetLongitudes(date)) {
      close(longitude, chart.bodies[body], `${chart.name} ${body}`);
    }
    close(meanNodeLongitude(julianCenturiesTT(date)), chart.bodies['mean Node'], `${chart.name} node`);
    close(chironLongitude(date), chart.bodies.Chiron, `${chart.name} Chiron`);
  }
});

test('Ascendant and Midheaven agree with Swiss Ephemeris, including inside the polar circle', () => {
  for (const chart of reference.charts) {
    const { ascendant, midheaven } = chartAngles(skyFor(chart));
    close(ascendant, chart.ascendant, `${chart.name} Ascendant`);
    close(midheaven, chart.midheaven, `${chart.name} Midheaven`);
  }
});

test('Placidus cusps agree with Swiss Ephemeris', () => {
  const placidus = reference.charts.filter((chart) => !/polar/.test(chart.name));
  assert.equal(placidus.length, 5);
  for (const chart of placidus) {
    const { system, cusps } = houseCusps(skyFor(chart));
    assert.equal(system, 'placidus');
    cusps.forEach((cusp, index) => close(cusp, chart.houses[index], `${chart.name} house ${index + 1}`));
  }
});

test('Chiron is unknown outside the table, and continuous across it', () => {
  assert.equal(chironLongitude(new Date('1899-12-31T00:00:00Z')), null);
  assert.equal(chironLongitude(new Date('2101-06-01T00:00:00Z')), null);
  assert.ok(Number.isFinite(chironLongitude(new Date('1900-01-02T00:00:00Z'))));
  assert.ok(Number.isFinite(chironLongitude(new Date('2100-12-20T00:00:00Z'))));
  // Between table rows it never jumps: under a quarter degree a day.
  for (let day = 0; day < 4000; day += 1) {
    const at = Date.UTC(1990, 0, 1) + day * 86400000;
    const step = norm360(chironLongitude(new Date(at + 86400000)) - chironLongitude(new Date(at)) + 180) - 180;
    assert.ok(Math.abs(step) < 0.25, `${new Date(at).toISOString()} moved ${step}`);
  }
});

'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
// What a shared birth chart must not tell: when, and by which clock, somebody was born.
const test = require('node:test');
const assert = require('node:assert/strict');
const astrology = serverRequire('./services/astrologyService');
const { shareableResult } = serverRequire('./services/shareService');

const URUMQI = { birthDate: '1990-01-15', birthTime: '08:30', latitude: 43.825, longitude: 87.6 };
const BORDER = { birthDate: '1991-02-16', birthTime: '09:10', latitude: 27.01, longitude: 84.87 };
const RESULTS = {
  astrology_natal: astrology.computeNatalChart(URUMQI),
  astrology_transit: astrology.computeTransitChart({ ...BORDER, transitDate: '2027-01-01' }),
  astrology_yearly: { kind: 'yearly', natal: astrology.computeNatalChart(BORDER), events: [], caveats: astrology.computeNatalChart(BORDER).caveats },
  astrology_synastry: astrology.computeSynastryChart({ ...URUMQI, partner: BORDER }),
};

function longitudes(value) {
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, inner]) => (key === 'longitude' ? [inner] : longitudes(inner)));
}

test('a shared chart gives longitudes no finer than the degrees it shows', () => {
  for (const [type, result] of Object.entries(RESULTS)) {
    const shared = longitudes(shareableResult(type, result));
    assert.ok(shared.length >= 12, type);
    for (const longitude of shared) assert.equal(longitude, Math.round(longitude * 100) / 100, type);
  }
  // The owner's own copy is left as it was.
  assert.ok(longitudes(RESULTS.astrology_natal).some((longitude) => longitude !== Math.round(longitude * 100) / 100));
});

test('a shared chart keeps no caveat that names a time zone, but keeps the others', () => {
  for (const [type, result] of Object.entries(RESULTS)) {
    assert.match(JSON.stringify(result), /Asia\//, type);
    assert.doesNotMatch(JSON.stringify(shareableResult(type, result)), /Asia\/|time zone/, type);
  }
  const untimed = astrology.computeNatalChart({ birthDate: '1990-01-15' });
  assert.match(shareableResult('astrology_natal', untimed).caveats.join(' '), /No birth time given/);
});

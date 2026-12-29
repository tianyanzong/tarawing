'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const test = require('node:test');
const assert = require('node:assert/strict');
const { norm360 } = serverRequire('./domain/astrology/zodiac');
const { chartAngles } = serverRequire('./domain/astrology/angles');
const { houseCusps, houseOf } = serverRequire('./domain/astrology/houses');

const RAD = Math.PI / 180;
const OBLIQUITY = 23.4377;
const LATITUDES = [-66, -45, -33.87, 0, 23.4, 51.5, 66];
const RAMCS = Array.from({ length: 22 }, (_, index) => index * 17 + 0.3);

/** Signed difference a - b in (-180, 180]. */
const delta = (a, b) => 180 - norm360(180 - (a - b));
const close = (a, b, message, tolerance = 1e-6) => assert.ok(Math.abs(delta(a, b)) < tolerance, `${message}: ${a} vs ${b}`);

/** Equatorial position of a point on the ecliptic, independent of the code under test. */
function equatorial(longitude) {
  const l = longitude * RAD;
  const e = OBLIQUITY * RAD;
  return {
    rightAscension: norm360(Math.atan2(Math.sin(l) * Math.cos(e), Math.cos(l)) / RAD),
    declination: Math.asin(Math.sin(e) * Math.sin(l)) / RAD,
  };
}
const diurnalSemiArc = (declination, latitude) => Math.acos(
  -Math.tan(latitude * RAD) * Math.tan(declination * RAD),
) / RAD;

test('the Midheaven culminates and the Ascendant sits on the eastern horizon', () => {
  for (const latitude of LATITUDES) {
    for (const ramc of RAMCS) {
      const { ascendant, midheaven } = chartAngles({ ramc, latitude, obliquity: OBLIQUITY });
      close(equatorial(midheaven).rightAscension, ramc, `MC lat ${latitude}`);
      const rising = equatorial(ascendant);
      close(rising.rightAscension - ramc, diurnalSemiArc(rising.declination, latitude), `Asc lat ${latitude} ramc ${ramc}`);
    }
  }
});

test('each Placidus cusp stands at its third of the semi-arc', () => {
  for (const latitude of LATITUDES) {
    for (const ramc of RAMCS) {
      const { system, houseSystemFallback, cusps } = houseCusps({ ramc, latitude, obliquity: OBLIQUITY });
      assert.equal(system, 'placidus', `lat ${latitude} ramc ${ramc}`);
      assert.equal(houseSystemFallback, false);
      for (const [house, fraction, fromLower] of [[11, 1 / 3, false], [12, 2 / 3, false], [2, -2 / 3, true], [3, -1 / 3, true]]) {
        const point = equatorial(cusps[house - 1]);
        const day = diurnalSemiArc(point.declination, latitude);
        const semiArc = fromLower ? 180 - day : day;
        close(point.rightAscension - ramc - (fromLower ? 180 : 0), fraction * semiArc, `house ${house} lat ${latitude} ramc ${ramc}`, 1e-5);
      }
    }
  }
});

test('opposite cusps are 180 degrees apart and cusps run in zodiac order', () => {
  for (const latitude of LATITUDES) {
    for (const ramc of RAMCS) {
      const { cusps } = houseCusps({ ramc, latitude, obliquity: OBLIQUITY });
      assert.equal(cusps.length, 12);
      const { ascendant, midheaven } = chartAngles({ ramc, latitude, obliquity: OBLIQUITY });
      close(cusps[0], ascendant, 'first cusp');
      close(cusps[9], midheaven, 'tenth cusp');
      cusps.forEach((cusp, index) => {
        close(cusps[(index + 6) % 12], cusp + 180, `opposite of ${index + 1}`);
        const width = norm360(cusps[(index + 1) % 12] - cusp);
        assert.ok(width > 0 && width < 180, `house ${index + 1} width ${width} at lat ${latitude} ramc ${ramc}`);
      });
    }
  }
});

test('at the equator the cusps divide right ascension evenly', () => {
  const { cusps } = houseCusps({ ramc: 40, latitude: 0, obliquity: OBLIQUITY });
  [10, 11, 12, 1, 2, 3].forEach((house, step) => {
    close(equatorial(cusps[house - 1]).rightAscension, 40 + step * 30, `house ${house}`);
  });
});

test('inside the polar circle it falls back to whole-sign houses', () => {
  for (const latitude of [66.57, 70, 89.9, 90, -66.57, -80, -90]) {
    for (const ramc of RAMCS) {
      const { system, houseSystemFallback, cusps } = houseCusps({ ramc, latitude, obliquity: OBLIQUITY });
      assert.equal(system, 'whole_sign', `lat ${latitude}`);
      assert.equal(houseSystemFallback, true);
      const { ascendant, midheaven } = chartAngles({ ramc, latitude, obliquity: OBLIQUITY });
      assert.ok(Number.isFinite(ascendant) && Number.isFinite(midheaven));
      assert.equal(cusps[0], Math.floor(ascendant / 30) * 30);
      cusps.forEach((cusp, index) => assert.equal(cusp, (cusps[0] + index * 30) % 360));
      const ahead = norm360(ascendant - midheaven);
      assert.ok(ahead > 0 && ahead < 180, `Ascendant ${ahead} after MC at lat ${latitude} ramc ${ramc}`);
    }
  }
});

test('finds the house of a longitude, including a house spanning 0 Aries', () => {
  const cusps = Array.from({ length: 12 }, (_, index) => norm360(350 + index * 30));
  assert.equal(houseOf(350, cusps), 1);
  assert.equal(houseOf(5, cusps), 1);
  assert.equal(houseOf(20, cusps), 2);
  assert.equal(houseOf(349.99, cusps), 12);
});

test('every latitude gets houses, and the fallback is marked exactly when it is used', () => {
  for (let latitude = -90; latitude <= 90; latitude += 0.5) {
    const { system, houseSystemFallback, cusps } = houseCusps({ ramc: 123.4, latitude, obliquity: OBLIQUITY });
    assert.ok(cusps.length === 12 && cusps.every(Number.isFinite), `lat ${latitude}`);
    assert.equal(houseSystemFallback, system !== 'placidus', `lat ${latitude}`);
  }
});

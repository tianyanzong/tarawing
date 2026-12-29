'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const test = require('node:test');
const assert = require('node:assert/strict');
const { computeNatalChart } = serverRequire('./services/astrologyService');

const RAD = Math.PI / 180;

/**
 * Where an ecliptic point sits in the local sky, derived here from spherical
 * astronomy so the check does not depend on the Ascendant formula under test.
 */
function horizontalPosition(eclipticLongitude, utcIso, latitude, longitude) {
  const jd = Date.parse(utcIso) / 86400000 + 2440587.5;
  const T = (jd - 2451545.0) / 36525;
  const eps = (23.439291 - 0.0130042 * T) * RAD;
  const lst = (280.46061837 + 360.98564736629 * (jd - 2451545.0) + longitude) * RAD;
  const lambda = eclipticLongitude * RAD;
  const rightAscension = Math.atan2(Math.sin(lambda) * Math.cos(eps), Math.cos(lambda));
  const declination = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const hourAngle = lst - rightAscension;
  const lat = latitude * RAD;
  const altitude = Math.asin(
    Math.sin(lat) * Math.sin(declination)
      + Math.cos(lat) * Math.cos(declination) * Math.cos(hourAngle),
  ) / RAD;
  // A negative hour angle means the point has not crossed the meridian yet.
  return { altitude, isEastern: Math.sin(hourAngle) < 0 };
}

test('Ascendant is the ecliptic point rising on the eastern horizon', () => {
  const places = [
    { latitude: -60, longitude: -70 },
    { latitude: -33.87, longitude: 151.21 },
    { latitude: 0, longitude: 0 },
    { latitude: 40.71, longitude: -74.01 },
    { latitude: 51.5, longitude: -0.12 },
    { latitude: 64, longitude: 25 },
  ];
  for (const place of places) {
    for (let minutes = 0; minutes < 1440; minutes += 97) {
      const birthTime = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
      const chart = computeNatalChart({ birthDate: '1992-04-18', birthTime, ...place });
      const sky = horizontalPosition(
        chart.ascendant.longitude, chart.utcDate, place.latitude, place.longitude,
      );
      const where = `lat ${place.latitude}, ${birthTime} UTC`;
      assert.ok(Math.abs(sky.altitude) < 0.05, `${where}: altitude ${sky.altitude}`);
      assert.ok(sky.isEastern, `${where}: Ascendant is on the western horizon (the Descendant)`);
    }
  }
});

test('at sunrise the Ascendant is close to the Sun', () => {
  const chart = computeNatalChart({
    birthDate: '2000-03-20', birthTime: '06:05', latitude: 0, longitude: 0,
  });
  const separation = Math.abs(((chart.ascendant.longitude - chart.sun.longitude + 540) % 360) - 180);
  assert.ok(separation < 2, `separation ${separation}`);
});

const BIRTH = {
  birthDate: '1992-04-18', birthTime: '08:30', latitude: -33.8688, longitude: 151.2093, timezoneOffsetMinutes: 600,
};

test('a full chart has ten planets in houses, both angles and aspects', () => {
  const chart = computeNatalChart(BIRTH);
  assert.deepEqual(
    chart.planets.map((planet) => planet.body),
    ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto', 'Chiron', 'North Node'],
  );
  assert.ok(chart.planets.every((planet) => planet.house >= 1 && planet.house <= 12));
  assert.equal(chart.houses.system, 'placidus');
  assert.equal(chart.houses.houseSystemFallback, false);
  assert.deepEqual(chart.houses.cusps.map((cusp) => cusp.house), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.equal(chart.houses.cusps[0].longitude, chart.ascendant.longitude);
  assert.equal(chart.houses.cusps[9].longitude, chart.midheaven.longitude);
  assert.equal(chart.sun.longitude, chart.planets[0].longitude);
  assert.equal(chart.moon.sign, 'Scorpio');
  assert.ok(chart.aspects.length > 0);
  assert.deepEqual(chart.caveats, []);
  assert.equal(chart.planetsNote, undefined);
});

test('without a birth time or place nothing that depends on them is invented', () => {
  for (const [missing, pattern] of [[{ birthTime: undefined }, /birth time/i], [{ latitude: undefined }, /birth location/i]]) {
    const chart = computeNatalChart({ ...BIRTH, ...missing });
    assert.equal(chart.ascendant, null);
    assert.equal(chart.midheaven, null);
    assert.equal(chart.houses, null);
    assert.equal(chart.planets.length, 12);
    assert.ok(chart.aspects.every((aspect) => ![aspect.a, aspect.b].some((body) => ANGLES.includes(body))));
    assert.ok(chart.planets.every((planet) => planet.house === null));
    assert.ok(chart.caveats.some((caveat) => pattern.test(caveat)), chart.caveats.join(' '));
  }
  assert.match(computeNatalChart({ ...BIRTH, birthTime: undefined }).moon.precisionNote, /noon/i);
  assert.equal(computeNatalChart(BIRTH).moon.precisionNote, undefined);
});

test('a polar birthplace gets whole-sign houses and says so', () => {
  const chart = computeNatalChart({ ...BIRTH, latitude: 78.22, longitude: 15.65 });
  assert.equal(chart.houses.system, 'whole_sign');
  assert.equal(chart.houses.houseSystemFallback, true);
  assert.ok(chart.houses.cusps.every((cusp) => cusp.degreeInSign === 0));
  assert.ok(chart.caveats.some((caveat) => /whole-sign/.test(caveat)));
  assert.ok(chart.planets.every((planet) => planet.house >= 1));
});

const ANGLES = ['Ascendant', 'Midheaven'];
const motion = (birthDate) => Object.fromEntries(
  computeNatalChart({ birthDate }).planets.map((planet) => [planet.body, planet.retrograde]),
);

test('marks retrograde bodies', () => {
  // Mercury was retrograde 1-25 April 2024, Mars 30 October 2022 - 12 January 2023.
  assert.equal(motion('2024-04-10').Mercury, true);
  assert.equal(motion('2024-05-15').Mercury, false);
  assert.equal(motion('2022-12-01').Mars, true);
  const any = motion('2022-12-01');
  assert.equal(any.Sun, false);
  assert.equal(any.Moon, false);
  assert.equal(any['North Node'], true);
});

test('aspects include the angles but never pair them with each other or the node', () => {
  const seen = new Set();
  for (let hour = 0; hour < 24; hour += 1) {
    const chart = computeNatalChart({ ...BIRTH, birthTime: `${String(hour).padStart(2, '0')}:00` });
    for (const { a, b } of chart.aspects) {
      assert.ok(!(ANGLES.includes(a) && ANGLES.includes(b)), `${a} ${b}`);
      assert.ok(![a, b].includes('North Node'));
      seen.add(a); seen.add(b);
    }
  }
  assert.ok(seen.has('Ascendant') && seen.has('Midheaven') && seen.has('Chiron'));
});

test('Chiron is in every chart from 1800 to 2200; beyond the table it is left out and the chart says so', () => {
  for (const birthDate of ['1800-01-01', '1850-06-01', '2150-06-01', '2200-12-31']) {
    const chart = computeNatalChart({ birthDate });
    assert.ok(chart.planets.some((planet) => planet.body === 'Chiron'), birthDate);
    assert.ok(!chart.caveats.some((caveat) => /Chiron/.test(caveat)), birthDate);
  }
  const chart = computeNatalChart({ birthDate: '1750-06-01' });
  assert.ok(!chart.planets.some((planet) => planet.body === 'Chiron'));
  assert.ok(chart.caveats.some((caveat) => /Chiron/.test(caveat)));
});

test('the chart records which time zone it used', () => {
  const { timezoneOffsetMinutes: _manual, ...detected } = BIRTH;
  const chart = computeNatalChart(detected);
  assert.deepEqual(chart.time, {
    timeZone: 'Australia/Sydney', offsetMinutes: 600, utcOffsetSeconds: 36000, source: 'birthplace',
  });
  assert.equal(chart.utcDate, '1992-04-17T22:30:00.000Z');
});

test('a chart gives the mean node with its opposite, and the true node beside it', () => {
  const chart = computeNatalChart(BIRTH);
  const { type, north, south, trueNorth } = chart.nodes;
  assert.equal(type, 'mean');
  assert.equal(north.longitude, chart.planets.find((planet) => planet.body === 'North Node').longitude);
  assert.ok(Math.abs(Math.abs(north.longitude - south.longitude) - 180) < 1e-5);
  // Swiss Ephemeris: 272.72375 for this instant.
  assert.ok(Math.abs(trueNorth.longitude - 272.72375) < 0.02, String(trueNorth.longitude));
});

test('a birth chart says of each aspect between bodies whether it was closing, but not for the angles', () => {
  const chart = computeNatalChart(BIRTH);
  const later = computeNatalChart({ ...BIRTH, birthTime: '08:31' });
  const orbAt = (result, { a, b, type }) => {
    const at = (body) => result.planets.find((planet) => planet.body === body).longitude;
    const apart = Math.abs((((at(a) - at(b)) % 360) + 540) % 360 - 180);
    return Math.abs(apart - { conjunction: 0, sextile: 60, square: 90, trine: 120, opposition: 180 }[type]);
  };
  let checked = 0;
  for (const aspect of chart.aspects) {
    if (ANGLES.includes(aspect.a) || ANGLES.includes(aspect.b)) {
      assert.equal(aspect.phase, null, `${aspect.a} ${aspect.b}`);
      continue;
    }
    const change = orbAt(later, aspect) - orbAt(chart, aspect);
    // Six decimals are too few to see the slowest pairs move within a minute.
    if (Math.abs(change) < 5e-6) continue;
    assert.equal(aspect.phase, change < 0 ? 'applying' : 'separating', `${aspect.a} ${aspect.type} ${aspect.b}`);
    checked += 1;
  }
  assert.ok(checked >= 4, `only ${checked} pairs checked`);
});

test('without a birth time a phase the day could change is left open', () => {
  let open = 0;
  let known = 0;
  for (let day = 1; day <= 28; day += 1) {
    const birthDate = `1992-04-${String(day).padStart(2, '0')}`;
    const place = { latitude: BIRTH.latitude, longitude: BIRTH.longitude };
    const noon = computeNatalChart({ birthDate, ...place });
    const [first, last] = ['00:00', '23:59'].map((birthTime) => computeNatalChart({ birthDate, birthTime, ...place }));
    for (const { a, b, type, phase } of noon.aspects) {
      if (phase === null) { open += 1; continue; }
      known += 1;
      for (const edge of [first, last]) {
        const same = edge.aspects.find((aspect) => aspect.a === a && aspect.b === b && aspect.type === type);
        if (same) assert.equal(same.phase, phase, `${birthDate} ${a} ${type} ${b}`);
      }
    }
  }
  assert.ok(open > 0 && known > 100, `${open} open, ${known} known`);
});

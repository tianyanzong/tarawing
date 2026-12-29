'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const test = require('node:test');
const assert = require('node:assert/strict');
const reference = require('./fixtures/swetest-charts.json');
const { crossAspects } = serverRequire('./domain/astrology/aspects');
const { computeNatalChart } = serverRequire('./domain/astrology/chart');
const { computeSynastryChart } = serverRequire('./domain/astrology/synastry');
const { computeTransitChart } = serverRequire('./domain/astrology/transit');
const { orbLimit } = serverRequire('./domain/astrology/orbs');
const { norm360 } = serverRequire('./domain/astrology/zodiac');

const BIRTH = { birthDate: '1992-04-18', birthTime: '08:30', latitude: -33.8688, longitude: 151.2093 };
const PARTNER = { birthDate: '1990-11-02', birthTime: '17:45', latitude: 51.5072, longitude: -0.1276 };
const point = (body, longitude) => ({ body, longitude });
const separation = (a, b) => Math.abs(norm360(a - b + 180) - 180);

test('cross aspects pair every point of one set with every point of the other', () => {
  const found = crossAspects(
    [point('Sun', 0), point('Moon', 200)], [point('Sun', 2), point('Mars', 94)], 'transit',
  );
  assert.deepEqual(found, [{ a: 'Sun', b: 'Sun', type: 'conjunction', orb: 2, phase: null }]);
  assert.deepEqual(crossAspects([point('Sun', 0)], [point('Moon', 94)], 'synastry'), [
    { a: 'Sun', b: 'Moon', type: 'square', orb: 4, phase: null },
  ]);
});

test('a transit chart places the day\'s planets against the birth chart', () => {
  const chart = computeTransitChart({ ...BIRTH, transitDate: '2024-06-21', transitTime: '13:43' });
  assert.equal(chart.kind, 'transit');
  assert.deepEqual(chart.natal, computeNatalChart(BIRTH));
  assert.equal(chart.transit.date, '2024-06-21');
  // The clock time is read in the birthplace's zone (Sydney, UTC+10 in June).
  assert.equal(chart.transit.utcDate, '2024-06-21T03:43:00.000Z');
  const swiss = reference.charts.find((entry) => entry.instant === '2024-06-21T03:43:00Z');
  for (const planet of chart.transit.planets.filter((p) => p.body !== 'North Node')) {
    assert.ok(separation(planet.longitude, swiss.bodies[planet.body]) < 0.04, planet.body);
    assert.ok(planet.house >= 1 && planet.house <= 12, `${planet.body} has no natal house`);
  }
  assert.ok(chart.aspects.length > 0);
  for (const aspect of chart.aspects) {
    assert.ok(aspect.orb <= orbLimit('transit', aspect.type, aspect.a, aspect.b, aspect.phase));
    assert.ok(!['Ascendant', 'Midheaven', 'North Node'].includes(aspect.a), 'only moving bodies transit');
    assert.notEqual(aspect.b, 'North Node');
  }
});

test('a transit chart without a birth time has no houses or angle aspects', () => {
  const chart = computeTransitChart({ ...BIRTH, birthTime: undefined, transitDate: '2024-06-21' });
  assert.equal(chart.natal.houses, null);
  assert.ok(chart.transit.planets.every((planet) => planet.house === null));
  assert.ok(chart.aspects.every((aspect) => !['Ascendant', 'Midheaven'].includes(aspect.b)));
  assert.ok(chart.caveats.some((caveat) => /birth time/i.test(caveat)));
});

test('synastry compares two charts and places each person in the other\'s houses', () => {
  const chart = computeSynastryChart({ ...BIRTH, name: 'Ada', partner: { ...PARTNER, name: 'Ben' } });
  assert.equal(chart.kind, 'synastry');
  assert.equal(chart.first.name, 'Ada');
  assert.equal(chart.second.name, 'Ben');
  assert.deepEqual(chart.first.chart, computeNatalChart(BIRTH));
  assert.deepEqual(chart.second.chart, computeNatalChart(PARTNER));
  assert.ok(chart.aspects.length > 0);
  assert.ok(chart.aspects.every((aspect) => aspect.orb <= orbLimit('synastry', aspect.type, aspect.a, aspect.b, null)));
  assert.ok(chart.aspects.some((aspect) => ['Ascendant', 'Midheaven'].includes(aspect.a)));
  assert.ok(chart.aspects.every((aspect) => aspect.phase === null), 'two births share no moment');
  for (const overlay of [chart.overlays.firstInSecond, chart.overlays.secondInFirst]) {
    assert.ok(overlay.length >= 10);
    assert.ok(overlay.every((entry) => entry.house >= 1 && entry.house <= 12));
  }
  assert.equal(chart.score, undefined);
});

test('synastry invents no houses for a partner without a birth time', () => {
  const chart = computeSynastryChart({ ...BIRTH, partner: { birthDate: '1990-11-02' } });
  assert.equal(chart.first.name, 'You');
  assert.equal(chart.second.name, 'Partner');
  assert.equal(chart.overlays.firstInSecond, null, 'the partner has no houses');
  assert.ok(chart.overlays.secondInFirst.length >= 10);
  assert.ok(chart.caveats.some((caveat) => caveat.startsWith('Partner: ')));
});

test('a transit is applying when it is closer an hour later, also to an angle', () => {
  const at = (transitTime) => computeTransitChart({ ...BIRTH, transitDate: '2024-06-21', transitTime });
  const [now, later] = [at('13:00'), at('14:00')];
  let angles = 0;
  for (const { a, b, type, orb, phase } of now.aspects) {
    assert.ok(['applying', 'separating'].includes(phase), `${a} ${type} ${b}`);
    if (['Ascendant', 'Midheaven'].includes(b)) angles += 1;
    const next = later.aspects.find((aspect) => aspect.a === a && aspect.b === b && aspect.type === type);
    if (next && next.orb !== orb) assert.equal(phase, next.orb < orb ? 'applying' : 'separating', `${a} ${type} ${b}`);
  }
  assert.ok(angles > 0);
});

test('a transit read for a whole day leaves open what that day decides', () => {
  let open = 0;
  for (let day = 1; day <= 28; day += 1) {
    const chart = computeTransitChart({ ...BIRTH, transitDate: `2024-06-${String(day).padStart(2, '0')}` });
    for (const { a, orb, phase } of chart.aspects.filter((aspect) => aspect.a === 'Moon')) {
      // The Moon covers six to seven and a half degrees in twelve hours: more than any transit orb.
      assert.equal(phase, null, `${a} orb ${orb}`);
      open += 1;
    }
    assert.ok(chart.aspects.some((aspect) => aspect.phase));
  }
  assert.ok(open > 0);
});

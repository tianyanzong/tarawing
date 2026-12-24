'use strict';
// The twelve months ahead: when the slower planets meet a birth chart exactly,
// and when Jupiter and Saturn change birth house.
const { ASPECTS } = require('./aspects');
const { aspectPoints, computeNatalChart, pickBirth } = require('./chart');
const { planetLongitudes } = require('./ephemeris');
const { houseOf } = require('./houses');
const { norm360 } = require('./zodiac');

const DAY = 86400000;
// Short enough that even Mars moves under two degrees between samples.
const STEP = 2 * DAY;
const SLOW = ['Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'];
const HOUSE_BODIES = ['Jupiter', 'Saturn'];
// Mars passes often, so only its sharper contacts are worth a date.
const MARS_TYPES = new Set(['conjunction', 'square', 'opposition']);
const POINTS = new Set(['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Ascendant', 'Midheaven']);

const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);
/** Degrees from `target` to `longitude`, in (-180, 180]. */
const past = (longitude, target) => norm360(longitude - target + 180) - 180;

/** Every angle a transit can stand at from one birth point, both sides of it. */
function targetsFor(point, body) {
  return ASPECTS
    .filter(({ type }) => body !== 'Mars' || MARS_TYPES.has(type))
    .flatMap(({ type, angle }) => (angle % 180 === 0 ? [angle] : [angle, -angle])
      .map((offset) => ({ type, point: point.body, target: norm360(point.longitude + offset) })));
}

// Where a planet stands is the same for every chart, and charts of one year ask for the
// same moments, so positions are kept and shared. The limit holds about ten years.
const MAX_POSITIONS = 20000;
const positions = new Map();

function longitudeAt(body, ms) {
  const key = `${body} ${ms}`;
  let longitude = positions.get(key);
  if (longitude === undefined) {
    [{ longitude }] = planetLongitudes(new Date(ms), [body]);
    if (positions.size >= MAX_POSITIONS) positions.clear();
    positions.set(key, longitude);
  }
  return longitude;
}

/** Narrows the moment `body` reaches `target` between two samples. */
function crossingTime(body, target, from, to) {
  let [low, high] = [from, to];
  const startSide = Math.sign(past(longitudeAt(body, low), target));
  while (high - low > DAY / 4) {
    const middle = (low + high) / 2;
    const side = Math.sign(past(longitudeAt(body, middle), target));
    if (side === startSide) low = middle; else high = middle;
  }
  return high;
}

function bodyEvents(body, targets, cusps, start, end) {
  const events = [];
  let previousTime = start;
  let previous = longitudeAt(body, start);
  while (previousTime < end) {
    const time = Math.min(previousTime + STEP, end);
    const longitude = longitudeAt(body, time);
    const retrograde = past(longitude, previous) < 0;
    for (const { type, point, target } of targets) {
      const before = past(previous, target);
      const after = past(longitude, target);
      // A change of side, not the jump on the far side of the circle.
      if (before * after < 0 && Math.abs(after - before) < 180) {
        events.push({ date: isoDay(crossingTime(body, target, previousTime, time)), body, type, point, retrograde });
      }
    }
    if (cusps && HOUSE_BODIES.includes(body) && houseOf(longitude, cusps) !== houseOf(previous, cusps)) {
      // Forward it comes in over its new house's cusp; backward, over the cusp of the one it leaves.
      const house = houseOf(longitude, cusps);
      const cusp = cusps[(retrograde ? houseOf(previous, cusps) : house) - 1];
      events.push({ date: isoDay(crossingTime(body, cusp, previousTime, time)), body, type: 'house', house, retrograde });
    }
    previousTime = time;
    previous = longitude;
  }
  return events;
}

/**
 * The dated contacts of the year starting at `from`. `timeKnown` is false when
 * the birth time was not given: noon positions would date the Moon wrongly.
 */
function yearlyEvents(natal, from, { timeKnown, bodies = ['Mars', ...SLOW] }) {
  const start = from.getTime();
  // One day short of a year on, so the last day listed is the day before the anniversary.
  const end = Date.UTC(from.getUTCFullYear() + 1, from.getUTCMonth(), from.getUTCDate()) - 1;
  const points = aspectPoints(natal).filter(
    (point) => POINTS.has(point.body) && (timeKnown || point.body !== 'Moon'),
  );
  const cusps = natal.houses?.cusps.map((cusp) => cusp.longitude);
  return bodies
    .flatMap((body) => bodyEvents(body, points.flatMap((point) => targetsFor(point, body)), cusps, start, end))
    .sort((a, b) => a.date.localeCompare(b.date) || a.body.localeCompare(b.body));
}

/** A birth chart and the year starting on `transitDate` (today if not given). */
function computeYearChart(input) {
  const birth = pickBirth(input);
  const natal = computeNatalChart(birth);
  const from = input.transitDate || new Date().toISOString().slice(0, 10);
  const start = new Date(`${from}T00:00:00Z`);
  const events = yearlyEvents(natal, start, { timeKnown: !!birth.birthTime });
  const end = Date.UTC(start.getUTCFullYear() + 1, start.getUTCMonth(), start.getUTCDate()) - 1;
  return { kind: 'yearly', from, to: isoDay(end), natal, events, caveats: natal.caveats };
}

// What moves a relationship: the slower planets on the personal points.
const PAIR_POINTS = new Set(['Sun', 'Moon', 'Venus', 'Mars', 'Ascendant']);

/** The dated contacts of each of two birth charts over the same year. */
function pairTiming({ first, second }, from, timeKnown) {
  const start = new Date(`${from}T00:00:00Z`);
  const events = (chart, known) => yearlyEvents(chart, start, { timeKnown: known, bodies: SLOW }).filter(
    (event) => PAIR_POINTS.has(event.point),
  );
  return {
    from,
    to: isoDay(Date.UTC(start.getUTCFullYear() + 1, start.getUTCMonth(), start.getUTCDate()) - 1),
    first: events(first.chart, timeKnown.first),
    second: events(second.chart, timeKnown.second),
  };
}

module.exports = { computeYearChart, pairTiming, yearlyEvents };

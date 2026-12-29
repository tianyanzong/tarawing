'use strict';
// Sections of the detailed report that look beyond the birth chart:
// secondary progressions and returns, or the composite chart of a pair.
const { ASPECT_NOTES, POINT_THEMES } = require('../data/chartThemes');
const { heading: mark } = require('../domain/reportDoc');
const { compositeChart } = require('../domain/astrology/composite');
const { planetaryReturn, secondaryProgressions } = require('../domain/astrology/forecast');
const { orbText } = require('./chartText');
const { pairTimingLines } = require('./yearReport');

const PERSONAL_BODIES = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars'];
// What each body stands for when the chart belongs to a pair.
const COMPOSITE_THEMES = {
  Sun: 'the shared sense of purpose',
  Moon: 'shared moods and comfort',
  Mercury: 'the way the two talk things through',
  Venus: 'what the two enjoy and value together',
  Mars: 'the way the two act and disagree',
};
const day = (iso) => iso.slice(0, 10);
const inHouse = (house) => (house ? `, house ${house}` : '');

function aspectLines(aspects, limit, name) {
  return aspects.slice(0, limit).map(
    (aspect) => `${name(aspect)} (orb ${orbText(aspect)}) — ${ASPECT_NOTES[aspect.type]}.`,
  );
}

function progressionLines(natal, asOf) {
  const progressed = secondaryProgressions(natal, asOf);
  if (!progressed) return ['This date is before the birth, so there is nothing to progress.'];
  const bodies = progressed.planets
    .filter((planet) => PERSONAL_BODIES.includes(planet.body))
    .map((planet) => `Progressed ${planet.body} in ${planet.sign}${planet.house ? `, birth house ${planet.house}` : ''} — a slow change in ${POINT_THEMES[planet.body]}.`);
  // Outer planets barely move when progressed: their "contacts" are with their
  // own birth positions and say nothing about this date.
  const moving = progressed.aspects.filter((aspect) => PERSONAL_BODIES.includes(aspect.a));
  const contacts = aspectLines(
    moving, 5, ({ a, b, type }) => `Progressed ${a} ${type} birth ${b}`,
  );
  return [
    `As of ${day(progressed.asOf)} (age ${progressed.age}), counting one day after birth for each year of life.`,
    ...bodies,
    ...(contacts.length ? contacts : ['No progressed planet is within one degree of a birth position.']),
    // Without a birth time the chart assumes noon, which moves the Moon.
    ...(natal.houses ? [] : ['Without an exact birth time and place, read the progressed Moon as approximate.']),
  ];
}

function returnLines(body, natal, place, asOf) {
  const [name, period] = body === 'Sun' ? ['solar', 'year'] : ['lunar', 'month'];
  const chart = planetaryReturn(body, natal, place, asOf);
  if (!chart) {
    return [natal.houses
      ? `There is no ${name} return yet on this date.`
      : `A ${name} return needs an exact birth time and place.`];
  }
  const point = (wanted) => chart.planets.find((planet) => planet.body === wanted);
  const [sun, moon] = [point('Sun'), point('Moon')];
  return [
    `The ${period} beginning ${day(chart.utcDate)}: the ${body} back at its birth position, cast for the birthplace.`,
    `Return Ascendant in ${chart.ascendant.sign} — the tone this ${period} opens with.`,
    `Return Sun in ${sun.sign}${inHouse(sun.house)}; return Moon in ${moon.sign}${inHouse(moon.house)}.`,
    ...aspectLines(chart.aspects, 3, ({ a, b, type }) => `Return ${a} ${type} ${b}`),
  ];
}

function compositeLines({ first, second }) {
  const composite = compositeChart(first.chart, second.chart);
  const bodies = composite.planets
    .filter((planet) => PERSONAL_BODIES.includes(planet.body))
    .map((planet) => `Composite ${planet.body} in ${planet.sign} — it colours ${COMPOSITE_THEMES[planet.body]}.`);
  const angles = composite.ascendant
    ? [
      `Composite Ascendant in ${composite.ascendant.sign} — how the two come across together.`,
      `Composite Midheaven in ${composite.midheaven.sign} — what the pair is seen to be building.`,
    ]
    : ['Composite angles need both birth times and places.'];
  return [
    'The midpoint between the two charts, read as the relationship itself. Composite houses are not calculated.',
    ...bodies,
    ...angles,
    ...aspectLines(composite.aspects, 5, ({ a, b, type }) => `Composite ${a} ${type} ${b}`),
  ];
}

const section = (title, lines) => ['', mark(title), ...lines];

/**
 * Extra report lines for an astrology reading. Transits look from their own
 * date, a birth chart from `asOf`. Charts saved before planets were calculated
 * get nothing.
 */
function forecastLines(reading, asOf) {
  const result = reading.result_basic || {};
  if (reading.type === 'astrology_synastry') return section('COMPOSITE CHART', compositeLines(result));
  if (reading.type === 'astrology_relationship') {
    return [
      ...section('COMPOSITE CHART', compositeLines(result)),
      ...section('THE NEXT TWELVE MONTHS', pairTimingLines(result)),
    ];
  }

  // Transit and year-ahead results keep the birth chart inside them.
  const natal = result.natal || result;
  if (!natal.planets) return [];
  const date = result.kind === 'transit' ? new Date(result.transit.utcDate)
    : result.kind === 'yearly' ? new Date(`${result.from}T12:00:00Z`) : asOf;
  const place = reading.input_data || {};
  return [
    ...section('SECONDARY PROGRESSIONS', progressionLines(natal, date)),
    ...section('SOLAR RETURN', returnLines('Sun', natal, place, date)),
    ...section('LUNAR RETURN', returnLines('Moon', natal, place, date)),
  ];
}

module.exports = { forecastLines };

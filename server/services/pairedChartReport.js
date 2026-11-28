'use strict';
// Report content for the readings that compare two skies: transits and synastry.
const { ASPECT_NOTES, POINT_THEMES } = require('../data/chartThemes');
const { chartDataLines, planetLine } = require('./chartText');

const PAIRED_TYPES = new Set(['astrology_transit', 'astrology_synastry']);
const DETAIL_ASPECTS = 8;
// Whose house placements are worth spelling out between two people.
const PERSONAL_BODIES = new Set(['Sun', 'Moon', 'Venus', 'Mars']);

function aspectPhrase(result, { a, b, type }) {
  return result.kind === 'transit'
    ? `Transiting ${a} ${type} natal ${b}`
    : `${result.first.name}'s ${a} ${type} ${result.second.name}'s ${b}`;
}

const aspectWithOrb = (result, aspect) => `${aspectPhrase(result, aspect)} (orb ${aspect.orb}°)`;

/** The whole of both skies as lines, for AI prompts. */
function pairedDataLines(result) {
  const aspects = result.aspects.map((aspect) => `- ${aspectWithOrb(result, aspect)}.`);
  if (result.kind === 'transit') {
    return [
      'Birth chart:', ...chartDataLines(result.natal),
      `Transits on ${result.transit.date}:`, ...result.transit.planets.map(planetLine),
      'Transit aspects (houses above are natal houses):', ...aspects,
    ];
  }
  const { first, second, overlays } = result;
  const placements = (entries, guest, host) => (entries || []).map(
    (entry) => `- ${guest.name}'s ${entry.body} falls in ${host.name}'s house ${entry.house}.`,
  );
  return [
    `${first.name}'s chart:`, ...chartDataLines(first.chart),
    `${second.name}'s chart:`, ...chartDataLines(second.chart),
    'Aspects between the charts:', ...aspects,
    'House placements:',
    ...placements(overlays.firstInSecond, first, second),
    ...placements(overlays.secondInFirst, second, first),
    'This reading concerns two people. Do not score compatibility or predict whether the relationship will last.',
  ];
}

function pairedSummaryLines(result) {
  if (!result.aspects.length) {
    return [result.kind === 'transit'
      ? 'No close transits stand out on this date.'
      : 'No close aspects connect these two charts.'];
  }
  return result.aspects.slice(0, 3).map(
    (aspect) => `${aspectPhrase(result, aspect)} — ${ASPECT_NOTES[aspect.type]}.`,
  );
}

function aspectLines(result) {
  return result.aspects.slice(0, DETAIL_ASPECTS).map((aspect) => (
    `${aspectWithOrb(result, aspect)} — ${ASPECT_NOTES[aspect.type]}. It concerns ${POINT_THEMES[aspect.a] || aspect.a} and ${POINT_THEMES[aspect.b] || aspect.b}.`
  ));
}

function transitAnalysis(result) {
  const houses = result.transit.planets
    .filter((planet) => planet.house && planet.body !== 'North Node')
    .map((planet) => `Transiting ${planet.body} is in your house ${planet.house}.`);
  const [tightest] = result.aspects;
  return {
    heading: 'TRANSIT GUIDANCE',
    lines: [`Sky for ${result.transit.date}.`, ...aspectLines(result), ...houses, ...result.caveats],
    central: tightest
      ? `The closest contact on ${result.transit.date} is ${aspectPhrase(result, tightest)}. Read it as the theme most present now, not as an event that must happen.`
      : `No transit sits close to your birth chart on ${result.transit.date}, which makes this a time to act from your own priorities.`,
  };
}

function synastryAnalysis(result) {
  const { first, second, overlays } = result;
  const placements = [[overlays.firstInSecond, first, second], [overlays.secondInFirst, second, first]]
    .flatMap(([entries, guest, host]) => (entries || [])
      .filter((entry) => PERSONAL_BODIES.has(entry.body))
      .map((entry) => `${guest.name}'s ${entry.body} falls in ${host.name}'s house ${entry.house}.`));
  const [tightest] = result.aspects;
  return {
    heading: 'SYNASTRY GUIDANCE',
    lines: [...aspectLines(result), ...placements, ...result.caveats],
    central: tightest
      ? `The closest link between the two charts is ${aspectPhrase(result, tightest)}. It describes a pattern the two of you can notice and talk about; it does not decide how the relationship goes.`
      : 'The two charts share no close aspect, so what the two people choose to do carries the connection.',
  };
}

const pairedAnalysis = (result) => (
  result.kind === 'transit' ? transitAnalysis(result) : synastryAnalysis(result)
);

/** Data lines for any astrology reading. */
const readingDataLines = (result) => (
  result.kind ? pairedDataLines(result) : chartDataLines(result)
);

module.exports = { PAIRED_TYPES, pairedAnalysis, pairedSummaryLines, readingDataLines };

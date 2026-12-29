'use strict';
// Plain-text descriptions of chart data, shared by reports and AI prompts.

const HOUSE_SYSTEMS = { placidus: 'Placidus', whole_sign: 'Whole-sign' };

// The mean node always moves backwards, so saying so about it means nothing.
const isNotablyRetrograde = (planet) => !!planet.retrograde && planet.body !== 'North Node';

// Whether the contact is closing or opening is known only where both motions are.
const orbText = ({ orb, phase }) => `${orb}°${phase ? `, ${phase}` : ''}`;

const aspectName = ({ a, b, type }) => `${a} ${type} ${b}`;

function positionLine(label, point, { house, retrograde } = {}) {
  return `- ${label}: ${point.sign} at ${point.degreeInSign}°${house ? `, house ${house}` : ''}${retrograde ? ', retrograde' : ''}.`;
}

const planetLine = (planet) => positionLine(
  planet.body, planet, { house: planet.house, retrograde: isNotablyRetrograde(planet) },
);

/**
 * A birth chart as lines. Charts saved before planets and houses existed have
 * only the Sun, Moon and Ascendant.
 */
function chartDataLines(chart) {
  const lines = chart.planets
    ? chart.planets.map(planetLine)
    : [['Sun', chart.sun], ['Moon', chart.moon]]
      .filter(([, point]) => point)
      .map(([label, point]) => positionLine(label, point));
  if (chart.ascendant) lines.push(positionLine('Ascendant', chart.ascendant));
  if (chart.midheaven) lines.push(positionLine('Midheaven', chart.midheaven));
  if (chart.houses) lines.push(`- House system: ${HOUSE_SYSTEMS[chart.houses.system]}.`);
  for (const aspect of chart.aspects || []) lines.push(`- ${aspectName(aspect)} (orb ${orbText(aspect)}).`);
  return lines;
}

module.exports = {
  HOUSE_SYSTEMS, aspectName, chartDataLines, isNotablyRetrograde, orbText, planetLine,
};

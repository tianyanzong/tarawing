'use strict';
// The simple and detailed reports for a birth chart.
const { ASPECT_NOTES, PLANET_THEMES, POINT_THEMES } = require('../data/chartThemes');
const { ZODIAC_TRAITS, elementPairNote } = require('../data/zodiacTraits');
const { heading: mark } = require('../domain/reportDoc');
const { HOUSE_SYSTEMS, aspectName, isNotablyRetrograde, orbText } = require('./chartText');
const { forecastLines } = require('./forecastReport');
const { FOCUS_GUIDANCE, detectQuestionFocus, reportShell } = require('./reportGuidance');

const TENSE = new Set(['square', 'opposition']);
const FLOWING = new Set(['trine', 'sextile']);

/** How this chart's Sun and Moon stand to each other, from its own aspects. */
function sunMoonAspect(chart) {
  const pair = (aspect) => [aspect.a, aspect.b].sort().join() === 'Moon,Sun';
  return (chart.aspects || []).find(pair)?.type || null;
}

/** Report lines for everything beyond the Sun, Moon and Ascendant. */
function extendedChartLines(chart) {
  const lines = [];
  if (chart.midheaven) {
    lines.push(`${chart.midheaven.sign} Midheaven at ${chart.midheaven.degreeInSign}° — the direction your public work tends to take.`);
  }
  for (const planet of chart.planets || []) {
    const theme = PLANET_THEMES[planet.body];
    if (!theme) continue;
    const house = planet.house ? `, house ${planet.house}` : '';
    const retrograde = isNotablyRetrograde(planet) ? ' (retrograde: turned inward or revisited)' : '';
    lines.push(`${planet.body} in ${planet.sign}${house}${retrograde} — ${theme}: here that tends to be ${ZODIAC_TRAITS[planet.sign]?.trait || 'distinctly itself'}.`);
  }
  // Only the tightest few: a full list would bury what stands out.
  for (const aspect of (chart.aspects || []).slice(0, 5)) {
    lines.push(`${aspectName(aspect)} (orb ${orbText(aspect)}) — ${ASPECT_NOTES[aspect.type]}.`);
  }
  if (chart.houses) lines.push(`Houses are calculated with the ${HOUSE_SYSTEMS[chart.houses.system]} system.`);
  return lines;
}

function simpleAstrologyReport(reading) {
  const chart = reading.result_basic || {};
  const trait = (point) => ZODIAC_TRAITS[point.sign]?.trait || 'a sign in its own right';
  const parts = [];
  if (chart.sun) parts.push(`Sun in ${chart.sun.sign} — ${trait(chart.sun)}. This is the core of how you act and what you aim at.`);
  if (chart.moon) parts.push(`Moon in ${chart.moon.sign} — ${trait(chart.moon)}. This is what you need in order to feel settled.`);
  if (chart.ascendant) parts.push(`Ascendant in ${chart.ascendant.sign} — ${trait(chart.ascendant)}. This is the first impression you tend to give.`);
  if (chart.sun && chart.moon) {
    parts.push(`Sun and Moon together: ${elementPairNote(ZODIAC_TRAITS[chart.sun.sign]?.element, ZODIAC_TRAITS[chart.moon.sign]?.element)}.`);
  }
  const closest = (chart.aspects || []).slice(0, 3);
  if (closest.length) {
    parts.push('', mark('CLOSEST ASPECTS'), ...closest.map(
      (aspect) => `${aspectName(aspect)} — ${ASPECT_NOTES[aspect.type]}. It concerns ${POINT_THEMES[aspect.a] || aspect.a} and ${POINT_THEMES[aspect.b] || aspect.b}.`,
    ));
  }
  if (chart.caveats?.length) parts.push('', mark('WHAT LIMITS THIS READING'), ...chart.caveats);
  const lead = reading.question
    ? `On "${reading.question}", here's what your chart offers at a glance:`
    : "Here's what your chart offers at a glance:";
  return [lead, '', ...parts].join('\n');
}

/** The central pattern of a birth chart, worded after its own Sun-Moon relationship. */
function natalPattern(chart, label, focus) {
  if (!chart.sun || !chart.moon) {
    return {
      central: 'The available chart points are a lens on how you tend to approach things, not a fixed verdict.',
      closing: 'Use the chart as a lens rather than a verdict.',
    };
  }
  const subject = !label || focus === 'general' ? '' : `For a question about ${label}, `;
  const start = `The chart combines the Sun in ${chart.sun.sign} with the Moon in ${chart.moon.sign}. Read together,`;
  const sentence = (text) => `${subject}${subject ? text : text[0].toUpperCase() + text.slice(1)}`;
  const aspect = sunMoonAspect(chart);
  if (TENSE.has(aspect)) {
    return {
      central: `${start} with the two in ${aspect}, this points to a tension between the way you want to act in the world and the way you need to feel secure. ${sentence('that tension is the central clue: a sustainable decision has to satisfy both, not only the more visible impulse.')}`,
      closing: 'Your chart suggests that the answer becomes clearer when you stop treating your first instinct and emotional need as competing answers.',
    };
  }
  if (FLOWING.has(aspect) || aspect === 'conjunction') {
    const how = aspect === 'conjunction'
      ? 'what you want and what you need act as one'
      : 'the way you want to act and the way you need to feel secure can support each other';
    return {
      central: `${start} with the two in ${aspect}, ${how}. ${sentence('that agreement is something to build on, and to check rather than assume.')}`,
      closing: 'Your chart suggests your instinct and your emotional needs can pull the same way here.',
    };
  }
  const note = elementPairNote(ZODIAC_TRAITS[chart.sun.sign]?.element, ZODIAC_TRAITS[chart.moon.sign]?.element);
  return {
    central: `${start} the mix is ${note}. ${sentence('notice which of the two is speaking before you decide.')}`,
    closing: 'Your chart shows how you tend to approach this; it is not a verdict.',
  };
}

function detailedAstrologyReport(reading, asOf) {
  const chart = reading.result_basic || {};
  const focus = detectQuestionFocus(reading.question);
  const guidance = FOCUS_GUIDANCE[focus];
  const lines = [];
  if (chart.sun) {
    const trait = ZODIAC_TRAITS[chart.sun.sign];
    lines.push(`${chart.sun.sign} Sun at ${chart.sun.degreeInSign}° — your core identity tends to be ${trait?.trait || 'distinctly itself'}, expressed through a ${trait?.modality || ''} ${trait?.element || ''} style.`);
  }
  if (chart.moon) {
    const trait = ZODIAC_TRAITS[chart.moon.sign];
    lines.push(`${chart.moon.sign} Moon at ${chart.moon.degreeInSign}° — your emotional style tends to be ${trait?.trait || 'distinctly your own'}.`);
  }
  if (chart.sun && chart.moon) {
    lines.push(`Sun and Moon together: ${elementPairNote(ZODIAC_TRAITS[chart.sun.sign]?.element, ZODIAC_TRAITS[chart.moon.sign]?.element)}. For your ${chart.sun.sign} Sun and ${chart.moon.sign} Moon, the practical task is to align what you consciously want with what you emotionally need.`);
  }
  if (chart.ascendant) {
    const trait = ZODIAC_TRAITS[chart.ascendant.sign];
    lines.push(`${chart.ascendant.sign} Ascendant at ${chart.ascendant.degreeInSign}° — this is the approach others are most likely to encounter first: ${trait?.trait || 'a particular outward style'}.`);
  }
  lines.push(...extendedChartLines(chart));
  if (Array.isArray(chart.caveats) && chart.caveats.length) {
    lines.push(`Chart caveat: ${chart.caveats.join(' ')}`);
  }
  if (chart.planetsNote) lines.push(chart.planetsNote);
  lines.push(...forecastLines(reading, asOf));

  const { central, closing } = natalPattern(chart, reading.question ? guidance.label : null, focus);

  return reportShell({
    reading,
    focus,
    direct: `${guidance.direct} ${closing}`,
    central,
    analysis: {
      heading: 'CHART-POINT GUIDANCE',
      lines,
    },
  });
}

module.exports = { detailedAstrologyReport, simpleAstrologyReport };

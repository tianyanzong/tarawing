'use strict';
// Report content for the year-ahead reading: what the dated contacts say.
const { ASPECT_NOTES, POINT_THEMES } = require('../data/chartThemes');
const { chartDataLines } = require('./chartText');
const { heading: mark } = require('../domain/reportDoc');

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];
// The slower the planet and the harder the angle, the longer a contact is felt.
const BODY_WEIGHT = { Pluto: 5, Neptune: 4, Uranus: 4, Saturn: 3, Jupiter: 2, Mars: 0 };
const TYPE_WEIGHT = { conjunction: 3, opposition: 2, square: 2, trine: 1, sextile: 0 };
const POINT_WEIGHT = { Sun: 2, Moon: 2, Ascendant: 2, Midheaven: 1 };
const HEADLINES = 5;

const monthName = (key) => `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;
const dayName = (iso) => `${Number(iso.slice(8))} ${monthName(iso)}`;
const weight = (event) => BODY_WEIGHT[event.body] + TYPE_WEIGHT[event.type] + (POINT_WEIGHT[event.point] || 0);

const contactName = ({ body, type, point }, owner = 'your') => `Transiting ${body} ${type} ${owner} birth ${point}`;

function eventLine(event, owner) {
  if (event.type === 'house') {
    return `${dayName(event.date)} — ${event.body} enters your birth house ${event.house}${event.retrograde ? ' (moving backwards)' : ''}.`;
  }
  return `${dayName(event.date)} — ${contactName(event, owner)}${event.retrograde ? ' (retrograde pass)' : ''}: ${ASPECT_NOTES[event.type]}. It concerns ${POINT_THEMES[event.point] || event.point}.`;
}

/** The twelve calendar months from the start date (thirteen if it starts mid-month). */
function monthKeys({ from, to }) {
  const keys = [];
  let [year, month] = from.split('-').map(Number);
  while (keys.at(-1) !== to.slice(0, 7)) {
    keys.push(`${year}-${String(month).padStart(2, '0')}`);
    month += 1;
    if (month > 12) { month = 1; year += 1; }
  }
  return keys;
}

/** Each distinct contact once, the weightiest first, with every date it is exact. */
function themes(result) {
  const found = new Map();
  for (const event of result.events.filter((item) => item.type !== 'house')) {
    const key = `${event.body}|${event.type}|${event.point}`;
    if (!found.has(key)) found.set(key, { ...event, dates: [] });
    found.get(key).dates.push(event.date);
  }
  return [...found.values()].sort((a, b) => weight(b) - weight(a) || a.date.localeCompare(b.date));
}

const themeLine = (theme) => (
  `${contactName(theme)} — ${ASPECT_NOTES[theme.type]}. It concerns ${POINT_THEMES[theme.point] || theme.point}. Exact on ${theme.dates.map(dayName).join(', ')}.`
);

function centralPattern(result) {
  const [main] = themes(result);
  return main
    ? `The weightiest contact of the year is ${contactName(main)}, first exact on ${dayName(main.dates[0])}. Read it as the theme that keeps returning, not as an event that must happen.`
    : 'No slower planet meets your birth chart exactly this year, which makes it a year to act from your own priorities.';
}

/** The free report: the few themes that shape the year. */
function yearSummaryLines(result) {
  return [
    mark('THE YEAR AT A GLANCE'),
    `From ${dayName(result.from)} to ${dayName(result.to)}.`,
    centralPattern(result),
    '',
    mark('MAIN THEMES'),
    ...themes(result).slice(0, HEADLINES).map(themeLine),
    ...(result.caveats?.length ? ['', mark('WHAT LIMITS THIS READING'), ...result.caveats] : []),
  ];
}

/** Every dated contact, month by month. */
function timelineLines(result) {
  return monthKeys(result).flatMap((key) => {
    const events = result.events.filter((event) => event.date.startsWith(key));
    return ['', monthName(key), ...(events.length ? events.map((event) => eventLine(event)) : ['No exact contact this month: a stretch to carry on with what is already moving.'])];
  });
}

function yearAnalysis(result) {
  return {
    heading: 'YOUR TWELVE MONTHS',
    lines: [...timelineLines(result), '', ...(result.caveats || [])],
    central: centralPattern(result),
  };
}

/** For two people: each one's dated contacts, in date order under their name. */
function pairTimingLines({ first, second, timing }) {
  const person = ({ name }, events) => {
    const [title, owner] = name === 'You' ? ['Your year', 'your'] : [`${name}'s year`, `${name}'s`];
    const lines = events.map((event) => eventLine(event, owner));
    return ['', title, ...(lines.length ? lines : ['No slower planet meets a personal point exactly this year.'])];
  };
  return [
    `From ${dayName(timing.from)} to ${dayName(timing.to)}: when the slower planets touch each of you.`,
    ...person(first, timing.first),
    ...person(second, timing.second),
  ];
}

/** The birth chart and the timeline as lines, for AI prompts. */
const yearDataLines = (result) => [
  'Birth chart:', ...chartDataLines(result.natal),
  `Exact contacts from ${result.from} to ${result.to}:`, ...timelineLines(result).filter(Boolean),
];

module.exports = {
  contactName, dayName, pairTimingLines, themes, yearAnalysis, yearDataLines, yearSummaryLines,
};

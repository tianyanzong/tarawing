'use strict';
// What stands out in a reading, found by rules before a model is asked. The report is
// built around these few entries, so it need not give every card or planet equal room.
// Everything named here is in the reading itself; nothing is guessed.
const { ASPECT_NOTES, POINT_THEMES, POINT_TOPICS } = require('../data/chartThemes');
const { SPREADS } = require('../data/spreads');
const { cardAction, keyCards, named, score, suitOf } = require('./cardConnections');
const { isNotablyRetrograde, orbText } = require('./chartText');
const { aspectPhrase, whose } = require('./pairedChartReport');
const { contactName, dayName, themes } = require('./yearReport');

const MAX_FOCUS = 4;
const PER_KIND = 2;

/** `weight` only ranks an entry; it is not sent. */
const feature = (weight, kind, evidence, tension) => ({ weight, kind, evidence, tension });

const list = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

// ---- Cards ----

const MAJOR_SHARE = 0.5;
const REVERSED_SHARE = 0.7;
const DOMINANT_SHARE = 0.6;
// With fewer suited cards an absent suit is only to be expected.
const MIN_SUITED = 5;
const TAROT_ELEMENTS = { wands: 'fire', cups: 'water', swords: 'air', pentacles: 'earth' };
const ELEMENT_THEMES = {
  fire: 'drive and initiative', water: 'feeling and closeness', air: 'thinking and talking things through', earth: 'practical and material ground',
};

// Positions that answer each other, by their place in the layout, most telling first.
const POSITION_PAIRS = {
  lenormand_pair: [[0, 1]],
  holy_triangle: [[0, 2], [1, 2]],
  gypsy_cross: [[1, 2], [3, 4]],
  hexagram: [[3, 4], [2, 6], [1, 5]],
  solomon_star: [[3, 4], [5, 7], [0, 1]],
  seven_planets: [[0, 1], [3, 4], [5, 6]],
};

const inPosition = ({ position, card }) => (position === 'Draw' ? named(card) : `${named(card)} in ${position}`);

function positionFeatures(type, cards) {
  const dealt = new Map(cards.map((entry) => [entry.position, entry]));
  return (POSITION_PAIRS[type] || []).flatMap((pair, index) => {
    const [first, second] = pair.map((place) => dealt.get(SPREADS[type].positions[place]));
    if (!first || !second) return [];
    const tones = [score(first.card), score(second.card)];
    const evidence = [first, second].map(inPosition);
    if (tones[0] * tones[1] === -1) {
      const [easy, hard] = tones[0] > 0 ? [first, second] : [second, first];
      return [feature(8 - index, 'position_conflict', evidence,
        `${easy.position} is easy going while ${hard.position} is hard going: explain how one limits or relieves the other.`)];
    }
    if (index === 0 && tones[0] === -1 && tones[1] === -1) {
      return [feature(6, 'position_strain', evidence, `${first.position} and ${second.position} are both hard going: explain what the two have in common.`)];
    }
    return [];
  });
}

function elementFeatures(cards) {
  const suited = cards.filter(({ card }) => card.arcana === 'minor' && suitOf(card));
  if (suited.length < MIN_SUITED) return [];
  const inSuit = (suit) => suited.filter(({ card }) => suitOf(card) === suit);
  const suits = Object.keys(TAROT_ELEMENTS).sort((a, b) => inSuit(b).length - inSuit(a).length);
  const missing = suits.filter((suit) => !inSuit(suit).length);
  const strongest = inSuit(suits[0]);
  const ruled = strongest.length / suited.length >= DOMINANT_SHARE;
  if (!ruled && missing.length < 2) return [];
  const about = (suit) => `${TAROT_ELEMENTS[suit]} (${ELEMENT_THEMES[TAROT_ELEMENTS[suit]]})`;
  return [feature(missing.length > 1 ? 6 : 5, 'element_imbalance', strongest.map(inPosition), [
    ruled ? `${strongest.length} of ${suited.length} suited cards are ${about(suits[0])}.` : `The strongest element is ${about(suits[0])}.`,
    ...(missing.length ? [`There is no ${list(missing.map(about))}: explain what goes unattended.`] : []),
  ].join(' '))];
}

function cardFeatures({ type }, cards) {
  if (!cards.length) return [];
  const found = [...positionFeatures(type, cards), ...elementFeatures(cards)];
  if (cards.length >= 3) {
    const majors = cards.filter(({ card }) => card.arcana === 'major');
    if (majors.length / cards.length >= MAJOR_SHARE) {
      found.push(feature(5 + 4 * (majors.length / cards.length), 'major_arcana_high', majors.map(inPosition),
        `${majors.length} of ${cards.length} cards are major arcana, where about 3 in 10 would be usual: larger themes outweigh daily detail. Say what links them.`));
    }
    const reversed = cards.filter(({ card }) => card.reversed === true);
    if (reversed.length / cards.length >= REVERSED_SHARE) {
      found.push(feature(5, 'reversals_high', reversed.map(inPosition),
        `${reversed.length} of ${cards.length} cards are reversed: explain what is held back or turned inward across them.`));
    }
  }
  if (found.length) return found;
  const keys = keyCards(type, cards);
  return keys.length
    ? [feature(1, 'key_cards', keys.map(inPosition), `No single pattern stands out, so start here. ${cardAction(type, cards) || ''}`.trim())]
    : [];
}

// ---- One chart ----

const PLANETS = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'];
// Points that differ between people born in the same year.
const PERSONAL = new Set(['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Ascendant', 'Midheaven']);
const HEAVY = new Set(['Saturn', 'Uranus', 'Neptune', 'Pluto', 'Chiron']);
const SLOW = new Set(['Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto']);
const HARD = new Set(['conjunction', 'square', 'opposition']);
const CLOSE_ORB = 2;
const STELLIUM = 4;
const DOMINANT_PLANETS = 6;
const ANGULAR_HOUSES = { 1: 'self and first impressions', 4: 'home and roots', 7: 'partnership', 10: 'work and public role' };
const RETROGRADE_WATCHED = new Set(['Mercury', 'Venus', 'Mars']);
const ELEMENTS = ['fire', 'earth', 'air', 'water'];
// Without a birth time the Moon is somewhere within half a day's motion of noon.
const MOON_DOUBT = 7.5;

const elementAt = (longitude) => ELEMENTS[Math.floor((((longitude % 360) + 360) % 360) / 30) % 4];
const moonIsUnsure = (chart) => !!chart.moon?.precisionNote;
/** The aspects that hold whatever the birth time was. */
const sureAspects = (chart) => (chart.aspects || []).filter(({ a, b }) => !moonIsUnsure(chart) || (a !== 'Moon' && b !== 'Moon'));

/** `Mars in Aries, house 10`, or just the name for a point the chart does not hold. */
function placed(chart, body) {
  const point = chart.planets?.find((planet) => planet.body === body)
    || { Ascendant: chart.ascendant, Midheaven: chart.midheaven, Sun: chart.sun, Moon: chart.moon }[body];
  if (!point) return body;
  return `${body} in ${point.sign}${point.house ? `, house ${point.house}` : ''}`;
}

/** T-squares and grand crosses that touch a personal point, tightest first. */
function configurations(chart) {
  const aspects = sureAspects(chart);
  const between = (type, x, y) => aspects.find(({ a, b, type: kind }) => kind === type && ((a === x && b === y) || (a === y && b === x)));
  const bodies = [...new Set(aspects.flatMap(({ a, b }) => [a, b]))];
  const squares = aspects.filter(({ type }) => type === 'opposition').flatMap((opposition) => {
    const { a, b } = opposition;
    return bodies.flatMap((apex) => {
      const sides = [between('square', a, apex), between('square', b, apex)];
      if (!sides[0] || !sides[1] || ![a, b, apex].some((body) => PERSONAL.has(body))) return [];
      return [{ ends: [a, b], apex, members: [a, b, apex], orb: opposition.orb + sides[0].orb + sides[1].orb }];
    });
  }).sort((x, y) => x.orb - y.orb);

  const crosses = new Map();
  for (const one of squares) {
    const other = squares.find(({ ends, apex }) => apex !== one.apex && ends.every((end) => one.ends.includes(end)) && between('opposition', apex, one.apex));
    if (other) {
      const members = [...one.ends, one.apex, other.apex];
      const key = [...members].sort().join();
      if (!crosses.has(key)) crosses.set(key, { members, pairs: [one.ends, [one.apex, other.apex]] });
    }
  }
  const inCross = ({ members }) => [...crosses.values()].some((cross) => members.every((body) => cross.members.includes(body)));
  // Two that press on one planet tell the same story: the tightest stands for both.
  const tightest = squares.filter((square, index) => squares.findIndex(({ apex }) => apex === square.apex) === index);
  return { crosses: [...crosses.values()], squares: tightest.filter((square) => !inCross(square)) };
}

function configurationFeatures(chart, owner) {
  const { crosses, squares } = configurations(chart);
  const evidence = (members) => members.map((body) => owner + placed(chart, body));
  return [
    ...crosses.map(({ members, pairs }) => feature(10, 'grand_cross', evidence(members),
      `Two oppositions cross: ${pairs.map((pair) => pair.join(' against ')).join(', and ')}. Relief on one side adds pressure on another: explain the trade.`)),
    ...squares.map(({ ends, apex, members }) => feature(9, 't_square', evidence(members),
      `${list(ends)} pull against each other and both press on ${apex} (${POINT_TOPICS[apex] || apex}): that is where the strain shows and where it can be worked with.`)),
  ].slice(0, PER_KIND);
}

function elementFeature(chart, owner) {
  const unsure = moonIsUnsure(chart);
  const planets = chart.planets.filter(({ body }) => PLANETS.includes(body));
  const counted = [...planets.filter(({ body }) => !unsure || body !== 'Moon'), ...(chart.ascendant ? [{ body: 'Ascendant', ...chart.ascendant }] : [])];
  const of = (element) => counted.filter(({ longitude }) => elementAt(longitude) === element);
  const moon = planets.find(({ body }) => body === 'Moon');
  const possible = unsure && moon ? [-MOON_DOUBT, 0, MOON_DOUBT].map((shift) => elementAt(moon.longitude + shift)) : [];
  const missing = ELEMENTS.filter((element) => !of(element).length && !possible.includes(element));
  const strongest = [...ELEMENTS].sort((a, b) => of(b).length - of(a).length)[0];
  const ruled = of(strongest).length >= DOMINANT_PLANETS;
  if (!missing.length && !ruled) return [];
  const about = (element) => `${element} (${ELEMENT_THEMES[element]})`;
  return [feature(5, 'element_imbalance', of(strongest).map(({ body }) => owner + placed(chart, body)), [
    `The strongest element is ${about(strongest)}, with ${of(strongest).length} of ${counted.length} points.`,
    ...(missing.length ? [`No point is in ${list(missing.map(about))}: explain what takes deliberate effort.`] : []),
  ].join(' '))];
}

function stelliumFeature(chart, owner) {
  const planets = chart.planets.filter(({ body }) => PLANETS.includes(body) && !(body === 'Moon' && moonIsUnsure(chart)));
  const groups = ['sign', 'house'].flatMap((field) => {
    const values = [...new Set(planets.map((planet) => planet[field]).filter(Boolean))];
    return values.map((value) => ({ where: field === 'sign' ? value : `house ${value}`, members: planets.filter((planet) => planet[field] === value) }));
  }).filter(({ members }) => members.length >= STELLIUM).sort((a, b) => b.members.length - a.members.length);
  return groups.slice(0, 1).map(({ where, members }) => feature(6, 'stellium', members.map(({ body }) => owner + placed(chart, body)),
    `${members.length} planets gather in ${where}: explain what this concentration favours and what it crowds out.`));
}

/** Planets that turn attention back on themselves in a house everybody notices. */
const retrogradeFeatures = (planets, label) => planets
  .filter((planet) => RETROGRADE_WATCHED.has(planet.body) && isNotablyRetrograde(planet) && Object.hasOwn(ANGULAR_HOUSES, planet.house))
  .map(({ body, sign, house }) => feature(body === 'Mercury' ? 7 : 6, 'retrograde_key_house', [`${label}${body} retrograde in ${sign}, house ${house}`],
    `${body} (${POINT_TOPICS[body]}) is retrograde in house ${house} (${ANGULAR_HOUSES[house]}): explain what is worth going over again there.`));

function closeContactFeatures(chart, owner, taken) {
  return sureAspects(chart)
    .filter(({ a, b, type, orb }) => HARD.has(type) && orb <= CLOSE_ORB
      && ((PERSONAL.has(a) && HEAVY.has(b)) || (PERSONAL.has(b) && HEAVY.has(a)))
      && !taken.some((members) => members.includes(a) && members.includes(b)))
    .map(({ a, b, type, orb, phase }) => feature(8 - orb, 'close_hard_aspect', [owner + placed(chart, a), owner + placed(chart, b)],
      `${a} ${type} ${b} (orb ${orbText({ orb, phase })}): ${ASPECT_NOTES[type]}.`));
}

/** The figures of a chart alone, for readings that are mainly about something else. */
const background = (chart, owner) => configurationFeatures(chart, owner).slice(0, 1).map((entry) => ({ ...entry, weight: 5 }));

function natalFeatures(chart, owner = '') {
  if (!chart.planets) {
    return chart.sun && chart.moon
      ? [feature(1, 'sun_moon', [placed(chart, 'Sun'), placed(chart, 'Moon')], 'Only these positions are known: explain how identity and emotional needs fit or rub.')]
      : [];
  }
  const { crosses, squares } = configurations(chart);
  const found = [
    ...configurationFeatures(chart, owner),
    ...closeContactFeatures(chart, owner, [...crosses, ...squares].slice(0, PER_KIND).map(({ members }) => members)),
    ...stelliumFeature(chart, owner),
    ...retrogradeFeatures(chart.planets, owner),
    ...elementFeature(chart, owner),
  ];
  if (found.length) return found;
  const [closest] = sureAspects(chart);
  return closest
    ? [feature(1, 'closest_aspect', [placed(chart, closest.a), placed(chart, closest.b)], `${closest.a} ${closest.type} ${closest.b} (orb ${orbText(closest)}): ${ASPECT_NOTES[closest.type]}.`)]
    : [feature(1, 'sun_placement', [placed(chart, 'Sun')], 'No aspect stands out: start from the Sun.')];
}

// ---- Two skies ----

function closestFeature(result, aspects) {
  const [closest] = aspects;
  return closest ? [feature(1, 'closest_aspect', [aspectPhrase(result, closest)], `Orb ${orbText(closest)}: ${ASPECT_NOTES[closest.type]}.`)] : [];
}

function transitFeatures(result) {
  const { natal, transit } = result;
  const aspects = result.aspects.filter(({ b }) => b !== 'Moon' || !moonIsUnsure(natal));
  const squares = (body, point) => aspects.some(({ a, b, type }) => a === body && b === point && type === 'square');
  const moving = [...SLOW].filter((body) => aspects.some(({ a }) => a === body));
  const closing = sureAspects(natal).filter(({ type, a, b }) => type === 'opposition' && (PERSONAL.has(a) || PERSONAL.has(b)))
    .flatMap(({ a, b }) => moving.filter((body) => squares(body, a) && squares(body, b)).map((body) => feature(10, 'transit_t_square',
      [`Transiting ${body}`, `birth ${placed(natal, a)}`, `birth ${placed(natal, b)}`],
      `Transiting ${body} squares both ends of the birth opposition between ${a} and ${b}: an old pull is under pressure now.`)));
  const contacts = aspects.filter(({ a, b, type, orb }) => SLOW.has(a) && PERSONAL.has(b) && HARD.has(type) && orb <= CLOSE_ORB)
    .map((aspect) => feature(9 - aspect.orb, 'close_transit', [aspectPhrase(result, aspect), `birth ${placed(natal, aspect.b)}`],
      `Orb ${orbText(aspect)}: ${ASPECT_NOTES[aspect.type]}. It concerns ${POINT_THEMES[aspect.b]}.`));
  const found = [...closing, ...contacts, ...retrogradeFeatures(transit.planets, 'Transiting '), ...background(natal, 'birth ')];
  // The transiting Moon has moved on within hours.
  return found.length ? found : closestFeature(result, aspects.filter(({ a }) => a !== 'Moon'));
}

const OVERLAID = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars'];
const OVERLAY_COUNT = 3;

function overlayFeatures(guest, host, entries) {
  const bodies = (entries || []).filter(({ body }) => OVERLAID.includes(body) && !(body === 'Moon' && moonIsUnsure(guest.chart)));
  return [...new Set(bodies.map(({ house }) => house))]
    .map((house) => ({ house, members: bodies.filter((entry) => entry.house === house) }))
    .filter(({ members }) => members.length >= OVERLAY_COUNT)
    .map(({ house, members }) => feature(6, 'house_emphasis', members.map(({ body }) => `${whose(guest.name)} ${body} in ${host.name === 'You' ? 'your' : whose(host.name)} house ${house}`),
      `${members.length} personal planets fall in one house of the other person: that area of life carries much of the contact.`));
}

function synastryFeatures(result) {
  const { first, second, overlays } = result;
  const unsure = { a: moonIsUnsure(first.chart), b: moonIsUnsure(second.chart) };
  const aspects = result.aspects.filter(({ a, b }) => !(a === 'Moon' && unsure.a) && !(b === 'Moon' && unsure.b));
  const personal = aspects.filter(({ a, b }) => PERSONAL.has(a) && PERSONAL.has(b));
  const bothWays = personal.flatMap((aspect) => {
    const back = aspect.a < aspect.b && personal.find(({ a, b }) => a === aspect.b && b === aspect.a);
    return back
      ? [feature(9, 'contact_both_ways', [aspectPhrase(result, aspect), aspectPhrase(result, back)],
        `The same two themes, ${POINT_TOPICS[aspect.a]} and ${POINT_TOPICS[aspect.b]}, meet in both directions: a pattern both people take part in.`)]
      : [];
  });
  const hard = aspects
    .filter(({ a, b, type, orb }) => HARD.has(type) && orb <= CLOSE_ORB && (PERSONAL.has(a) || PERSONAL.has(b)))
    .map((aspect) => feature(8 - aspect.orb, 'close_hard_aspect', [aspectPhrase(result, aspect)],
      `Orb ${orbText(aspect)}: ${ASPECT_NOTES[aspect.type]}. It links ${POINT_TOPICS[aspect.a]} with ${POINT_TOPICS[aspect.b]}.`));
  const found = [
    ...bothWays, ...hard,
    ...overlayFeatures(first, second, overlays?.firstInSecond), ...overlayFeatures(second, first, overlays?.secondInFirst),
    ...[first, second].flatMap(({ name, chart }) => background(chart, `${whose(name)} `)),
  ];
  return found.length ? found : closestFeature(result, aspects);
}

// ---- A year ----

function yearFeatures(result) {
  const contacts = themes(result).slice(0, PER_KIND + 1).map((theme, index) => {
    const again = theme.dates.length > 1;
    return feature(9 - index, again ? 'repeating_contact' : 'main_contact',
      [`${contactName(theme)}, exact on ${theme.dates.map(dayName).join(', ')}`],
      `${ASPECT_NOTES[theme.type]}. It concerns ${POINT_THEMES[theme.point]}.${again ? ` It is exact ${theme.dates.length} times, so follow how it develops between those dates.` : ''}`);
  });
  return contacts.length ? [...contacts, ...background(result.natal, 'birth ')] : natalFeatures(result.natal, 'birth ');
}

const BY_KIND = {
  transit: transitFeatures, synastry: synastryFeatures, yearly: yearFeatures,
};

/**
 * The reading's core tensions, weightiest first: `{ priority, kind, evidence, tension }`.
 * `evidence` names the cards or points with their positions; `tension` says what to explain.
 */
function extractCoreFocus(reading) {
  const result = reading.result_basic || {};
  const found = reading.type.startsWith('astrology_')
    ? (BY_KIND[result.kind] || natalFeatures)(result)
    : cardFeatures(reading, result.cards || []);
  const seen = {};
  return found
    .sort((a, b) => b.weight - a.weight)
    .filter(({ kind }) => { seen[kind] = (seen[kind] || 0) + 1; return seen[kind] <= PER_KIND; })
    .slice(0, MAX_FOCUS)
    .map(({ kind, evidence, tension }, index) => ({ priority: index + 1, kind, evidence, tension }));
}

module.exports = { MAX_FOCUS, extractCoreFocus };

'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);

// What stands out in a reading is worked out by rules before a model sees it.
const assert = require('node:assert/strict');
const test = require('node:test');
const { MAX_FOCUS, extractCoreFocus } = serverRequire('./services/featureExtractor');
const { FULL_DECK } = serverRequire('./data/tarotDeck');
const { SPREADS } = serverRequire('./data/spreads');
const { drawCards, drawSpread } = serverRequire('./services/cardService');
const { computeNatalChart } = serverRequire('./domain/astrology/chart');
const { computeSynastryChart } = serverRequire('./domain/astrology/synastry');
const { computeTransitChart } = serverRequire('./domain/astrology/transit');
const { computeYearChart } = serverRequire('./domain/astrology/yearAhead');

/** A spread with the named cards; a name starting with "-" is reversed. */
function spread(type, names) {
  const cards = names.map((name, index) => {
    const reversed = name.startsWith('-');
    const card = FULL_DECK.find((entry) => entry.name === name.replace(/^-/, ''));
    assert.ok(card, name);
    return { position: SPREADS[type].positions[index], card: { ...card, reversed, meaning: reversed ? card.reversed : card.upright } };
  });
  return { type, question: null, result_basic: { cards } };
}
const kinds = (reading) => extractCoreFocus(reading).map((entry) => entry.kind);
const entryOf = (reading, kind) => extractCoreFocus(reading).find((entry) => entry.kind === kind);

const BODIES = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'];
/** A chart whose bodies sit in the signs and houses given, spread over the zodiac otherwise. */
function chart(aspects, places = {}, extra = {}) {
  const signs = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn'];
  return {
    planets: BODIES.map((body, index) => ({
      body, sign: signs[index], degreeInSign: 10, longitude: index * 30 + 10, house: index + 1, retrograde: false, ...places[body],
    })),
    moon: { sign: 'Taurus', degreeInSign: 10, longitude: 40 },
    aspects: aspects.map(([a, type, b, orb = 3]) => ({ a, b, type, orb })),
    caveats: [],
    ...extra,
  };
}
const natal = (...args) => ({ type: 'astrology_natal', question: null, result_basic: chart(...args) });

test('a spread led by major arcana says so, with each card in its position', () => {
  const entry = entryOf(spread('holy_triangle', ['The Tower', 'Death', 'Two of Cups']), 'major_arcana_high');
  assert.deepEqual(entry.evidence, ['The Tower in Past', 'Death in Present']);
  assert.match(entry.tension, /2 of 3/);
  assert.ok(!kinds(spread('holy_triangle', ['The Tower', 'Three of Cups', 'Two of Cups'])).includes('major_arcana_high'));
});

test('positions that pull against each other are named together', () => {
  const reading = spread('solomon_star', [
    'Two of Cups', 'Three of Wands', 'Four of Swords', 'The Tower', 'The Star', 'Five of Pentacles', 'Six of Wands', 'Seven of Cups',
  ]);
  const entry = entryOf(reading, 'position_conflict');
  assert.deepEqual(entry.evidence, ['The Tower in What Blocks You', 'The Star in What Supports You']);
});

test('elements that are absent, and one that rules, are only judged with enough cards', () => {
  const names = ['Two of Cups', 'Three of Cups', 'Four of Cups', 'Six of Cups', 'Nine of Cups', 'Ten of Cups', 'Two of Wands'];
  const entry = entryOf(spread('hexagram', names), 'element_imbalance');
  assert.match(entry.tension, /water/);
  assert.match(entry.tension, /air/);
  assert.match(entry.tension, /earth/);
  assert.ok(!kinds(spread('holy_triangle', names.slice(0, 3))).includes('element_imbalance'), 'three cards can never show four suits');
});

test('a draw with nothing remarkable, or a single card, still gets a starting point', () => {
  const reading = { type: 'tarot', question: null, result_basic: { cards: [{ position: 'Draw', card: drawCards('tarot', 1)[0] }] } };
  assert.deepEqual(kinds(reading), ['key_cards']);
});

test('a T-square is found and names the planet that takes the pressure', () => {
  const entry = entryOf(natal([['Sun', 'opposition', 'Saturn'], ['Sun', 'square', 'Mars'], ['Mars', 'square', 'Saturn']]), 't_square');
  assert.equal(entry.evidence.length, 3);
  assert.match(entry.tension, /Mars/);
  assert.match(entry.evidence.join(), /house 5/);
});

test('two T-squares that press on the same planet are told once, by the tighter one', () => {
  const found = extractCoreFocus(natal([
    ['Sun', 'opposition', 'Saturn', 1], ['Sun', 'square', 'Mars', 3], ['Mars', 'square', 'Saturn', 3],
    ['Venus', 'opposition', 'Saturn', 4], ['Venus', 'square', 'Mars', 4],
  ])).filter(({ kind }) => kind === 't_square');
  assert.equal(found.length, 1);
  assert.match(found[0].tension, /^Sun and Saturn/);
});

test('two crossed oppositions are one grand cross, not a row of T-squares', () => {
  const found = kinds(natal([
    ['Sun', 'opposition', 'Saturn'], ['Moon', 'opposition', 'Mars'],
    ['Sun', 'square', 'Moon'], ['Sun', 'square', 'Mars'], ['Moon', 'square', 'Saturn'], ['Mars', 'square', 'Saturn'],
  ]));
  assert.ok(found.includes('grand_cross'));
  assert.ok(!found.includes('t_square'));
});

test('a T-square of slow planets alone belongs to a generation and is left out', () => {
  assert.ok(!kinds(natal([['Uranus', 'opposition', 'Neptune'], ['Uranus', 'square', 'Pluto'], ['Neptune', 'square', 'Pluto']])).includes('t_square'));
});

test('Mercury retrograde counts in an angular house only', () => {
  const at = (house) => kinds(natal([], { Mercury: { retrograde: true, house } }));
  assert.ok(at(7).includes('retrograde_key_house'));
  assert.ok(!at(6).includes('retrograde_key_house'));
  assert.ok(!at(null).includes('retrograde_key_house'), 'no birth time, no houses');
});

test('a missing element is reported, unless an uncertain Moon may supply it', () => {
  const fiery = Object.fromEntries(BODIES.map((body, index) => [body, { sign: ['Aries', 'Gemini', 'Virgo'][index % 3], longitude: [10, 70, 160][index % 3] }]));
  assert.match(entryOf(natal([], fiery), 'element_imbalance').tension, /water/);
  // At 28 degrees of Gemini the Moon may already be in Cancer.
  const late = { ...fiery, Moon: { sign: 'Gemini', longitude: 88 } };
  const unsure = natal([], late, { moon: { sign: 'Gemini', precisionNote: 'Assumes noon.' } });
  assert.doesNotMatch(entryOf(unsure, 'element_imbalance')?.tension || '', /water/);
});

test('without a birth time nothing is built on the Moon', () => {
  const moon = { moon: { sign: 'Taurus', precisionNote: 'Assumes noon.' } };
  const reading = natal([['Moon', 'opposition', 'Saturn', 0.1], ['Moon', 'square', 'Mars'], ['Mars', 'square', 'Saturn']], {}, moon);
  assert.doesNotMatch(JSON.stringify(extractCoreFocus(reading)), /Moon/);
});

test('a transit that closes a birth opposition into a T-square comes first', () => {
  const reading = {
    type: 'astrology_transit',
    question: null,
    result_basic: {
      kind: 'transit', natal: chart([['Sun', 'opposition', 'Mars']]),
      transit: { date: '2027-01-01', planets: chart([]).planets },
      aspects: [{ a: 'Saturn', b: 'Sun', type: 'square', orb: 1 }, { a: 'Saturn', b: 'Mars', type: 'square', orb: 2 }], caveats: [],
    },
  };
  const [first] = extractCoreFocus(reading);
  assert.equal(first.kind, 'transit_t_square');
  assert.equal(first.priority, 1);
});

test('charts saved in the old three-point shape do not fail', () => {
  const old = { type: 'astrology_natal', result_basic: { sun: { sign: 'Aries', degreeInSign: 1 }, moon: { sign: 'Cancer', degreeInSign: 2 }, caveats: [] } };
  assert.deepEqual(kinds(old), ['sun_moon']);
  assert.deepEqual(extractCoreFocus({ type: 'astrology_natal', result_basic: null }), []);
  assert.deepEqual(extractCoreFocus({ type: 'holy_triangle', result_basic: { cards: [] } }), []);
});

test('every kind of reading gets one to four ranked entries that name what they rest on', () => {
  const birth = { birthDate: '1990-06-15', birthTime: '08:30', latitude: -33.87, longitude: 151.21, transitDate: '2027-01-01' };
  const partner = { name: 'Ben', birthDate: '1988-11-02' };
  const readings = [
    ...Object.keys(SPREADS).flatMap((type) => Array.from({ length: 40 }, () => ({ type, result_basic: drawSpread(type) }))),
    { type: 'astrology_natal', result_basic: computeNatalChart(birth) },
    { type: 'astrology_transit', result_basic: computeTransitChart(birth) },
    { type: 'astrology_synastry', result_basic: computeSynastryChart({ ...birth, name: 'Ada', partner }) },
    { type: 'astrology_relationship', result_basic: computeSynastryChart({ ...birth, name: 'Ada', partner }) },
    { type: 'astrology_yearly', result_basic: computeYearChart(birth) },
  ];
  for (const reading of readings) {
    const focus = extractCoreFocus(reading);
    assert.ok(focus.length >= 1 && focus.length <= MAX_FOCUS, reading.type);
    focus.forEach((entry, index) => {
      assert.deepEqual(Object.keys(entry), ['priority', 'kind', 'evidence', 'tension']);
      assert.equal(entry.priority, index + 1);
      assert.ok(entry.evidence.length > 0 && entry.tension, reading.type);
      assert.doesNotMatch(JSON.stringify(entry), /undefined|null|NaN/, reading.type);
    });
  }
});

'use strict';
// One catalogue says what each reading type is called, costs and is dealt from.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { serverRequire } = require('./support/serviceDatabase');

const {
  CATEGORIES, READING_CATEGORIES, READING_TYPES, REQUESTED_TYPES, categoryOf,
} = serverRequire('./domain/readingTypes');
const { SPREADS } = serverRequire('./data/spreads');
const { SPREAD_DECK } = serverRequire('./services/cardService');
const { S } = serverRequire('./schemas');

const root = path.join(__dirname, '..', '..', 'server');

test('every type belongs to a category that exists, and every category is used', () => {
  const used = new Set(Object.values(READING_TYPES).map((type) => type.category));
  assert.deepEqual([...used].sort(), [...CATEGORIES].sort());
  assert.deepEqual(Object.keys(READING_CATEGORIES), CATEGORIES);
  assert.equal(categoryOf('holy_triangle'), 'spreads');
  assert.equal(categoryOf('constructor'), null);
});

test('every layout is dealt from the deck in the catalogue', () => {
  assert.deepEqual(Object.keys(SPREAD_DECK).sort(), Object.keys(SPREADS).sort());
  for (const [spread, deck] of Object.entries(SPREAD_DECK)) assert.equal(READING_TYPES[spread].deck, deck, spread);
  assert.equal(SPREAD_DECK.gypsy_cross, 'playing_cards_36');
});

test('a visitor can ask for every type except the one that is only kept for old readings', () => {
  assert.deepEqual(Object.keys(READING_TYPES).filter((type) => !REQUESTED_TYPES.includes(type)), ['lenormand']);
  const refused = S.createReading.safeParse({ type: 'lenormand' });
  assert.equal(refused.success, false);
});

test('a price can be set for every category', () => {
  const pricing = Object.fromEntries(CATEGORIES.map((category) => [category, { detail: 100, deepInsights: 200 }]));
  assert.deepEqual(S.siteSettings.parse({ pricing }).pricing, pricing);
});

test('no other server file keeps its own list of types or categories', () => {
  const files = fs.readdirSync(root, { recursive: true })
    .filter((file) => file.endsWith('.js') && !/node_modules/.test(file))
    .filter((file) => file !== path.join('domain', 'readingTypes.js'));
  const lists = files.filter((file) => {
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    return /'tarot',\s*'astrology',\s*'spreads'/.test(text)
      || /'gypsy_cross',\s*'hexagram'/.test(text)
      || /gypsy_cross: '/.test(text);
  });
  assert.deepEqual(lists, []);
});

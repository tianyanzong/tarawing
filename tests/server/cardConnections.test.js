'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
// What the cards of a draw say about one another, rule by rule.
const assert = require('node:assert/strict');
const test = require('node:test');
const { cardAction, connectionLines, keyLine } = serverRequire('./services/cardConnections');
const { SPREADS } = serverRequire('./data/spreads');
const { FULL_DECK } = serverRequire('./data/tarotDeck');
const { PLAYING_CARDS_DECK } = serverRequire('./data/playingCardsDeck');
const { LENORMAND_DECK } = serverRequire('./data/lenormandDeck');

/** Cards in the layout's position order: a name, or [name, extra fields]. */
const deal = (type, ...names) => names.map((entry, index) => {
  const [name, extra] = Array.isArray(entry) ? entry : [entry, {}];
  return {
    position: SPREADS[type]?.positions[index] || 'Draw',
    card: { name, meaning: `${name} speaks, plainly.`, ...extra },
  };
});
const text = (type, cards, options = {}) => connectionLines(type, cards, options).join('\n');

test('card names are not shared between decks, so one table per deck can be searched', () => {
  const names = [...FULL_DECK, ...PLAYING_CARDS_DECK, ...LENORMAND_DECK].map((card) => card.name);
  assert.equal(new Set(names).size, names.length);
});

test('a single tarot card: its arcana or suit, and one thing to notice', () => {
  const major = deal('tarot', ['Strength', { arcana: 'major', reversed: true }]);
  assert.match(text('tarot', major), /Strength \(reversed\) is major arcana: a larger theme\./);
  const minor = deal('tarot', ['Two of Cups', { arcana: 'minor', suit: 'cups' }]);
  assert.match(text('tarot', minor), /Cups speaks of feeling\./);
  assert.equal(cardAction('tarot', minor), 'Notice where feeling comes up this week, with Two of Cups in mind.');
  assert.equal(cardAction('tarot', major), 'Notice where the theme of Strength (reversed) shows up this week.');
});

test('a single playing card: the suit gives the area and the rank the pace', () => {
  const cards = deal('playing_cards', ['Ace of Hearts', { suit: 'Hearts', rank: 'A' }]);
  assert.match(text('playing_cards', cards), /Hearts set the area: love\. The Ace sets the pace: a fresh start\./);
  assert.equal(cardAction('playing_cards', cards), 'Take one practical step about love this week.');
});

test('a Lenormand pair: which card is the matter, and what the second does to it', () => {
  const cards = deal('lenormand_pair', 'Ship', 'Mountain');
  assert.match(text('lenormand_pair', cards), /Read Ship as the matter and Mountain as what shapes it\. The second card makes it heavier\./);
  assert.equal(cardAction('lenormand_pair', cards), 'Check the phrase against one fact you can verify.');
});

test('a Holy Triangle: how the past turns into what comes, and where to act', () => {
  const read = (past, future) => text('holy_triangle', deal('holy_triangle', past, 'Temperance', future));
  assert.match(read('The Tower', 'The Sun'), /From The Tower to The Sun: things ease\./);
  assert.match(read('The Sun', 'The Tower'), /From The Sun to The Tower: the going gets harder\./);
  assert.match(read('The Sun', 'The Star'), /the theme shifts rather than turns\./);
  const cards = deal('holy_triangle', 'The Tower', 'Temperance', 'The Star');
  assert.equal(cardAction('holy_triangle', cards), 'Act on Temperance: it is the card you can still work with.');
  assert.match(keyLine('holy_triangle', cards, { asked: true }), /^For your question, start with Temperance — Temperance speaks, plainly, and The Star — /);
  assert.match(keyLine('holy_triangle', cards, { asked: false }), /^Start with Temperance — /);
});

test('a Gypsy Cross: the ground, the help against the hindrance, the condition', () => {
  const read = (help, hinder) => text('gypsy_cross', deal('gypsy_cross', '7 of Hearts', help, hinder, '8 of Clubs', '9 of Hearts'));
  const strong = read('9 of Hearts', '2 of Hearts');
  assert.match(strong, /7 of Hearts rests on 8 of Clubs\./);
  assert.match(strong, /9 of Hearts against 2 of Hearts: the help reads stronger than the obstacle\./);
  assert.match(strong, /9 of Hearts holds only while that balance does\./);
  assert.match(read('10 of Spades', '9 of Hearts'), /neither clearly outweighs the other\./);
  assert.match(read('7 of Hearts', '10 of Spades'), /the obstacle reads heavier than the help for now\./);
  assert.equal(
    cardAction('gypsy_cross', deal('gypsy_cross', 'A', 'B', 'C', 'D', 'E')),
    'Use B before you fight C.',
  );
});

test('a Hexagram: inside and outside, and a future at odds with the likely outcome', () => {
  const read = (future, outcome) => text('hexagram', deal('hexagram', 'The Fool', 'The Fool', future, 'Strength', 'The Emperor', 'The Hermit', outcome));
  assert.match(read('The Sun', 'The Tower'), /Inside, Strength; outside, The Emperor\. The inside one is yours to work on\./);
  assert.match(read('The Sun', 'The Tower'), /The Sun and The Tower pull apart: following the advice may change the course\./);
  assert.doesNotMatch(read('The Sun', 'The Star'), /pull apart/);
  assert.equal(
    cardAction('hexagram', deal('hexagram', 'A', 'B', 'C', 'D', 'E', 'F', 'G')),
    'Turn F into one step with D in mind.',
  );
});

test('a Star of Solomon: three pairs, a possible explanation and a thread', () => {
  const cards = deal('solomon_star', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H');
  assert.deepEqual(connectionLines('solomon_star', cards, {}), [
    'Root to now: A, then B.',
    'C may explain the first pair; check it before relying on it.',
    'Block and support: D against E.',
    'Near and far: F is approaching, H is later and still open.',
    'G ties the three together.',
  ]);
  assert.equal(cardAction('solomon_star', cards), 'Lean on E to loosen D.');
});

test('Seven Planets: three groups, beginning nearest the question', () => {
  const cards = deal('seven_planets', 'A', 'B', 'C', 'D', 'E', 'F', 'G');
  const lines = text('seven_planets', cards, { focus: 'relationships' });
  assert.match(lines, /Who you are and what you need: A and B\./);
  assert.match(lines, /How you think, relate and act: C, D and E\./);
  assert.match(lines, /Where to grow and where to hold back: F and G\./);
  assert.match(lines, /Begin with D\./);
  assert.match(text('seven_planets', cards, { focus: 'career' }), /Begin with E\./);
  assert.equal(cardAction('seven_planets', cards, { focus: 'money' }), 'Give one step this week to where you can grow.');
});

test('cards saved with only a name and meaning, or a missing position, are still safe', () => {
  for (const type of [...Object.keys(SPREADS), 'tarot', 'playing_cards', 'lenormand']) {
    const count = SPREADS[type]?.cardCount || 1;
    const cards = deal(type, ...Array.from({ length: count }, (_, i) => `X${i}`));
    const all = [text(type, cards), cardAction(type, cards), keyLine(type, cards, { asked: true })].join('\n');
    assert.doesNotMatch(all, /undefined|null null|NaN/, type);
    const short = cards.slice(0, -1);
    assert.deepEqual(connectionLines(type, short, {}), [], type);
    assert.equal(cardAction(type, short), null, type);
    assert.equal(keyLine(type, short, {}), null, type);
  }
});

'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);

// Every minor arcana card and playing card has its own meaning, and the best
// known cards say what the tradition (and the artwork) says.
const assert = require('node:assert/strict');
const test = require('node:test');
const { FULL_DECK } = serverRequire('./data/tarotDeck');
const { PLAYING_CARDS_DECK, PLAYING_CARDS_36_DECK } = serverRequire('./data/playingCardsDeck');

const minors = FULL_DECK.filter((card) => card.arcana === 'minor');
const tarot = (name) => minors.find((card) => card.name === name);
const playing = (name) => PLAYING_CARDS_DECK.find((card) => card.name === name);
const distinct = (values) => new Set(values).size;

test('each of the 56 minor arcana cards has its own upright and reversed meaning', () => {
  assert.equal(minors.length, 56);
  assert.equal(distinct(minors.map((card) => card.upright)), 56);
  assert.equal(distinct(minors.map((card) => card.reversed)), 56);
  // No meaning is a rank phrase pasted onto a suit phrase.
  for (const card of minors) {
    for (const text of [card.upright, card.reversed]) {
      assert.doesNotMatch(text, /passion, ambition, and creative drive|emotion, relationship, and intuition|thought, conflict, and truth-telling|work, resources, and material security/, card.name);
      assert.match(text, /^[A-Z].*\.$/, `${card.name}: ${text}`);
      assert.ok(text.length <= 110, `${card.name} is too long for a card face: ${text}`);
    }
  }
});

test('the deck keeps the identities that stored readings and card art rely on', () => {
  assert.deepEqual(FULL_DECK.length, 78);
  assert.equal(tarot('Ace of Wands').id, 'minor_wands_0');
  assert.equal(tarot('King of Pentacles').id, 'minor_pentacles_55');
  assert.equal(tarot('Three of Swords').rank, 'Three');
  assert.equal(tarot('Three of Swords').suit, 'swords');
});

test('well known tarot cards read as the tradition and the artwork show', () => {
  const expected = {
    'Three of Swords': /heartbreak|sorrow|grief/i,
    'Nine of Swords': /worry|anxiety|sleepless/i,
    'Ten of Swords': /rock bottom|defeat|painful ending/i,
    'Five of Cups': /loss|regret/i,
    'Five of Pentacles': /hardship|exclusion|lack/i,
    'Nine of Cups': /wish|contentment|satisfaction/i,
    'Four of Wands': /celebration|home/i,
    'Two of Cups': /union|mutual|attraction/i,
    'Six of Swords': /away|passage|transition/i,
  };
  for (const [name, pattern] of Object.entries(expected)) assert.match(tarot(name).upright, pattern, name);
});

test('each of the 52 playing cards has its own meaning and a full name', () => {
  assert.equal(PLAYING_CARDS_DECK.length, 52);
  assert.equal(PLAYING_CARDS_36_DECK.length, 36);
  assert.equal(distinct(PLAYING_CARDS_DECK.map((card) => card.meaning)), 52);
  for (const card of PLAYING_CARDS_DECK) {
    assert.doesNotMatch(card.name, /^[AJQK] of /, card.name);
    assert.doesNotMatch(card.meaning, /^Points to /, card.name);
    assert.ok(card.meaning.length <= 110, `${card.name} is too long: ${card.meaning}`);
  }
  assert.deepEqual([playing('Queen of Hearts').rank, playing('Queen of Hearts').suit], ['Q', 'Hearts']);
});

test('well known playing cards keep their traditional character', () => {
  assert.match(playing('9 of Hearts').meaning, /wish/i);
  assert.match(playing('9 of Spades').meaning, /worry|grief/i);
  assert.doesNotMatch(playing('9 of Spades').meaning, /wish|fulfil/i);
  assert.match(playing('Ace of Spades').meaning, /ending/i);
  assert.match(playing('Ace of Hearts').meaning, /home|love/i);
  assert.match(playing('Ace of Clubs').meaning, /venture|letter|news|beginning/i);
  assert.match(playing('10 of Diamonds').meaning, /money|property|gain/i);
  assert.match(playing('5 of Spades').meaning, /quarrel|temper|dispute/i);
});

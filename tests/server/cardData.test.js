'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
// Every card of every deck has what the reports need to compare and combine it.
const assert = require('node:assert/strict');
const test = require('node:test');
const { CARD_TONES } = serverRequire('./data/cardTones');
const { LENORMAND_PHRASES } = serverRequire('./data/lenormandPhrases');
const { FULL_DECK: TAROT_DECK } = serverRequire('./data/tarotDeck');
const { PLAYING_CARDS_DECK } = serverRequire('./data/playingCardsDeck');
const { LENORMAND_DECK } = serverRequire('./data/lenormandDeck');

const TONES = new Set(['easy', 'hard', 'mixed']);

test('every card has a tone, both ways up in tarot', () => {
  assert.equal(TAROT_DECK.length, 78);
  for (const { name } of TAROT_DECK) {
    const pair = CARD_TONES.tarot[name];
    assert.ok(pair?.length === 2 && pair.every((tone) => TONES.has(tone)), name);
  }
  for (const [deck, cards] of [['playing_cards', PLAYING_CARDS_DECK], ['lenormand', LENORMAND_DECK]]) {
    for (const { name } of cards) assert.ok(TONES.has(CARD_TONES[deck][name]), `${deck} ${name}`);
  }
  assert.equal(CARD_TONES.tarot['The Sun'][0], 'easy');
  assert.equal(CARD_TONES.tarot['The Tower'][0], 'hard');
  assert.equal(CARD_TONES.tarot['Ten of Swords'][0], 'hard');
});

test('every Lenormand card can be either half of a phrase', () => {
  for (const { name } of LENORMAND_DECK) {
    const [noun, modifier] = LENORMAND_PHRASES[name] || [];
    assert.ok(noun && modifier, name);
  }
  assert.equal(LENORMAND_PHRASES.Ship[0], 'a journey or distance');
  assert.equal(LENORMAND_PHRASES.Letter[1], 'in writing');
});

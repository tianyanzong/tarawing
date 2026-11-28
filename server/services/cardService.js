/**
 * server/services/cardService.js
 * Shuffling and drawing for Tarot / Lenormand / Playing Cards, and mapping
 * draws onto named spread positions. Never uses Math.random(): the order comes
 * from domain/shuffle, seeded with server randomness (plus the visitor's
 * optional gesture digest), which matters for a divination product's
 * credibility.
 */
'use strict';
const { FULL_DECK } = require('../data/tarotDeck');
const { LENORMAND_DECK } = require('../data/lenormandDeck');
const { PLAYING_CARDS_DECK, PLAYING_CARDS_36_DECK } = require('../data/playingCardsDeck');
const { SPREADS } = require('../data/spreads');
const { createShuffler } = require('../domain/shuffle');

// Each Sacred Layout spread (plus the Seven Planets bridge spread) uses a
// fixed deck — this isn't a UI default, it's enforced here server-side so
// a crafted request can't override it. Gypsy Cross traditionally draws
// from a 36-card shortened pack, not the full 52; the others are Tarot-only.
const SPREAD_DECK = {
  lenormand_pair: 'lenormand',
  holy_triangle: 'tarot',
  gypsy_cross: 'playing_cards_36',
  hexagram: 'tarot',
  solomon_star: 'tarot',
  seven_planets: 'tarot',
};

function deckFor(name) {
  if (name === 'tarot') return FULL_DECK;
  if (name === 'lenormand') return LENORMAND_DECK;
  if (name === 'playing_cards') return PLAYING_CARDS_DECK;
  if (name === 'playing_cards_36') return PLAYING_CARDS_36_DECK;
  throw new Error(`Unknown deck: ${name}`);
}

/**
 * Draw `count` unique cards from the named deck. Tarot cards additionally
 * get an upright/reversed orientation via a secure coin flip.
 */
function drawCards(deckName, count, shuffler = createShuffler()) {
  const deck = deckFor(deckName);
  if (count > deck.length) throw new Error('Cannot draw more cards than the deck contains.');
  const drawn = shuffler.shuffle(deck).slice(0, count);
  if (deckName === 'tarot') {
    return drawn.map((card) => {
      const reversed = shuffler.coinFlip();
      return { ...card, reversed, meaning: reversed ? card.reversed : card.upright };
    });
  }
  return drawn.map((card) => ({ ...card, meaning: card.meaning }));
}

/**
 * Draw a full named spread. The deck is NOT a caller-supplied option; each
 * spread has exactly one correct deck (see SPREAD_DECK above), applied here
 * regardless of anything a client might send.
 */
function drawSpread(spreadKey, shuffler = createShuffler()) {
  const spread = SPREADS[spreadKey];
  if (!spread) throw new Error(`Unknown spread: ${spreadKey}`);
  const deckName = SPREAD_DECK[spreadKey];
  const cards = drawCards(deckName, spread.cardCount, shuffler);
  return {
    spread: spreadKey,
    label: spread.label,
    deck: deckName,
    cards: cards.map((card, i) => ({ position: spread.positions[i], card })),
  };
}

module.exports = { drawCards, drawSpread, SPREAD_DECK };

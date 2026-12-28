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
const { POSITION_ROLES } = require('../data/spreadText');
const { deckOf } = require('../domain/readingTypes');
const { createShuffler } = require('../domain/shuffle');
const { dealCards } = require('../domain/shuffle/deal');

// Each Sacred Layout spread (plus the Seven Planets bridge spread) uses a
// fixed deck — this isn't a UI default, it's enforced here server-side so
// a crafted request can't override it. The pack is in domain/readingTypes.
const SPREAD_DECK = Object.fromEntries(Object.keys(SPREADS).map((spread) => [spread, deckOf(spread)]));

function deckFor(name) {
  if (name === 'tarot') return FULL_DECK;
  if (name === 'lenormand') return LENORMAND_DECK;
  if (name === 'playing_cards') return PLAYING_CARDS_DECK;
  if (name === 'playing_cards_36') return PLAYING_CARDS_36_DECK;
  throw new Error(`Unknown deck: ${name}`);
}

/** A name for a card that is unique within its deck and does not change. */
function cardIdOf(card) {
  if (card.id) return `tarot_${card.id}`;
  if (card.n != null) return `lenormand_${card.n}`;
  return `playing_${card.suit}_${card.rank}`.toLowerCase();
}

/** The card's own data, with the meaning of the way it lies. Only tarot has a way up. */
function faceOf(deckName, card, isReversed) {
  if (deckName !== 'tarot') return { ...card };
  return { ...card, reversed: isReversed, meaning: isReversed ? card.reversed : card.upright };
}

/** Deals one card onto each of the named positions, as readings store them. */
function dealOnto(deckName, positions, shuffler, options) {
  const { dealt } = dealCards(deckFor(deckName), positions.length, shuffler, options);
  return dealt.map((entry) => {
    const position = positions[entry.positionIndex];
    // The other packs are read upright only.
    const isReversed = deckName === 'tarot' && entry.isReversed;
    return {
      position,
      positionIndex: entry.positionIndex,
      positionMeaning: POSITION_ROLES[position] || null,
      cardId: cardIdOf(entry.card),
      isReversed,
      card: faceOf(deckName, entry.card, isReversed),
    };
  });
}

/** Draw `count` unique cards from the named deck, without a layout. */
function drawCards(deckName, count, shuffler = createShuffler()) {
  return dealOnto(deckName, new Array(count).fill('Draw'), shuffler).map(({ card }) => card);
}

/** One card on its own, on the position `Draw`. */
function drawSingle(deckName, shuffler = createShuffler()) {
  return { deck: deckName, cards: dealOnto(deckName, ['Draw'], shuffler) };
}

/**
 * Draw a full named spread. The deck is NOT a caller-supplied option; each
 * spread has exactly one correct deck (see SPREAD_DECK above), applied here
 * regardless of anything a client might send. `options` are those of
 * `dealCards`; give the same to `drawProof`.
 */
function drawSpread(spreadKey, shuffler = createShuffler(), options = {}) {
  if (!Object.hasOwn(SPREADS, spreadKey)) throw new Error(`Unknown spread: ${spreadKey}`);
  const { label, positions } = SPREADS[spreadKey];
  const deckName = SPREAD_DECK[spreadKey];
  return { spread: spreadKey, label, deck: deckName, cards: dealOnto(deckName, positions, shuffler, options) };
}

module.exports = { drawCards, drawSingle, drawSpread, SPREAD_DECK };

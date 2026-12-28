'use strict';

const DEFAULTS = Object.freeze({ reversedProbability: 0.5, cut: false });

/**
 * Deals `count` different cards from one shuffled copy of `cards`: shuffle,
 * optional cut, then the top cards in order. A dealt card has left the pack,
 * so it cannot come twice, and nothing is kept between two calls.
 *
 * `reversedProbability` is the chance of each card lying upside down; 0 is for
 * packs that are read upright only.
 */
function dealCards(cards, count, shuffler, options = {}) {
  const { reversedProbability, cut } = { ...DEFAULTS, ...options };
  if (!Number.isInteger(count) || count < 1) throw new RangeError(`count must be a positive integer, got ${count}`);
  if (count > cards.length) throw new RangeError('Cannot draw more cards than the deck contains.');
  if (new Set(cards).size !== cards.length) throw new Error('The deck contains the same card twice.');

  const shuffled = shuffler.shuffle(cards);
  const cutPoint = cut ? shuffler.cutPoint(shuffled.length) : 0;
  const pack = [...shuffled.slice(cutPoint), ...shuffled.slice(0, cutPoint)];
  const dealt = pack.slice(0, count).map((card, positionIndex) => ({
    card, positionIndex, isReversed: shuffler.chance(reversedProbability),
  }));
  return { cutPoint, dealt };
}

/**
 * All it takes to deal the same cards again. The site repeats it in the browser
 * (client/features/draw/proof/replay.ts): raise `version`, and keep the old way
 * there, when the stream, the shuffle, the order of a deck or the order of
 * these steps changes.
 */
function drawProof(shuffler, options = {}) {
  return { version: 1, seed: shuffler.seed, seedHash: shuffler.seedHash, ...DEFAULTS, ...options };
}

module.exports = { dealCards, drawProof };

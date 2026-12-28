'use strict';
const { shuffle } = require('./fisherYates');
const { WORD_RANGE, createRandomStream, randomInt } = require('./randomStream');
const { createSeed, hashSeed } = require('./seed');

/**
 * One shuffler per reading: the deck order, the cut and any reversals come
 * from the same stream. `randomBytes` is only overridden to reproduce draws in
 * tests. The seed decides everything: it may be shown only once the cards are dealt.
 */
function createShuffler({ entropy, randomBytes } = {}) {
  const seed = createSeed(entropy, randomBytes);
  const nextUint32 = createRandomStream(seed);
  const nextInt = (maxExclusive) => randomInt(nextUint32, maxExclusive);
  return {
    seed: seed.toString('hex'),
    seedHash: hashSeed(seed),
    shuffle: (items) => shuffle(items, nextInt),
    /** How many cards are lifted off the top: at least one, and never all. */
    cutPoint: (size) => (size < 2 ? 0 : 1 + nextInt(size - 1)),
    /** True with the given probability, exact to one part in 2^32. */
    chance(probability) {
      if (typeof probability !== 'number' || !(probability >= 0 && probability <= 1)) {
        throw new RangeError(`probability must be a number from 0 to 1, got ${probability}`);
      }
      return nextInt(WORD_RANGE) < Math.round(probability * WORD_RANGE);
    },
  };
}

module.exports = { createShuffler };

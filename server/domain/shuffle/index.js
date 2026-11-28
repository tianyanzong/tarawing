'use strict';
const { shuffle } = require('./fisherYates');
const { createRandomStream, randomInt } = require('./randomStream');
const { createSeed } = require('./seed');

/**
 * One shuffler per reading: the deck order and any reversals come from the
 * same stream. `randomBytes` is only overridden to reproduce draws in tests.
 */
function createShuffler({ entropy, randomBytes } = {}) {
  const nextUint32 = createRandomStream(createSeed(entropy, randomBytes));
  const nextInt = (maxExclusive) => randomInt(nextUint32, maxExclusive);
  return {
    shuffle: (items) => shuffle(items, nextInt),
    coinFlip: () => nextInt(2) === 0,
  };
}

module.exports = { createShuffler };

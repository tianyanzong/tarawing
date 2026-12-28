import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { checkDraw } from '../../client/features/draw/proof/replay';
import type { DrawProof, SpreadResult } from '../../client/lib/types';

// Compiled to client/.test-dist/tests/client. The server deals, the browser's own code repeats it.
const server = (file: string) => require(path.resolve(__dirname, '../../../../server', file));
const { drawSingle, drawSpread } = server('services/cardService.js');
const { createShuffler } = server('domain/shuffle/index.js');
const { drawProof } = server('domain/shuffle/deal.js');
const { SPREADS } = server('data/spreads.js');

interface Draw { result: SpreadResult; proof: DrawProof }

function deal(type: string, options = {}): Draw {
  const shuffler = createShuffler();
  const result = type in SPREADS ? drawSpread(type, shuffler, options) : drawSingle(type, shuffler);
  return { result, proof: drawProof(shuffler, options) };
}

test('the browser repeats what the server dealt, for every layout and pack', async () => {
  for (const type of ['tarot', 'playing_cards', ...Object.keys(SPREADS)]) {
    for (let round = 0; round < 10; round += 1) {
      const { result, proof } = deal(type);
      assert.equal(await checkDraw(result, proof), true, `${type} ${proof.seed}`);
    }
  }
});

test('a cut and another chance of reversals are repeated too', async () => {
  for (const options of [{ cut: true }, { reversedProbability: 0.1 }, { cut: true, reversedProbability: 1 }]) {
    const { result, proof } = deal('hexagram', options);
    assert.equal(await checkDraw(result, proof), true, JSON.stringify(options));
  }
});

test('a changed card, orientation, seed or hash does not pass', async () => {
  const { result, proof } = deal('hexagram');
  const withFirst = (change: object) => ({
    ...result, cards: result.cards.map((entry, index) => (index ? entry : { ...entry, ...change })),
  });
  assert.equal(await checkDraw(withFirst({ cardId: result.cards[1].cardId }), proof), false);
  assert.equal(await checkDraw(withFirst({ isReversed: !result.cards[0].isReversed }), proof), false);
  assert.equal(await checkDraw(result, { ...proof, seedHash: '0'.repeat(64) }), false);
  const other = deal('hexagram').proof;
  assert.equal(await checkDraw(result, other), false);
});

test('a way of dealing this page does not know is an error, not a failed check', async () => {
  const { result, proof } = deal('hexagram');
  await assert.rejects(checkDraw(result, { ...proof, version: 2 }));
  await assert.rejects(checkDraw({ ...result, deck: 'unknown' }, proof));
});

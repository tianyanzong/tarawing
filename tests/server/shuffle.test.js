'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { createSeed } = serverRequire('./domain/shuffle/seed');
const { createRandomStream, randomInt } = serverRequire('./domain/shuffle/randomStream');
const { shuffle } = serverRequire('./domain/shuffle/fisherYates');
const { createShuffler } = serverRequire('./domain/shuffle');
const { drawCards, drawSpread } = serverRequire('./services/cardService');

const fixedBytes = (fill) => (size) => Buffer.alloc(size, fill);
const hmac = (key, data) => crypto.createHmac('sha256', key).update(data).digest();
const DIGEST_A = 'a'.repeat(64);
const DIGEST_B = 'b'.repeat(64);
const deck = Array.from({ length: 78 }, (_, index) => index);

test('the seed is HMAC-SHA256 of the entropy keyed by 32 server bytes', () => {
  const requested = [];
  const seed = createSeed(DIGEST_A, (size) => { requested.push(size); return Buffer.alloc(size, 7); });
  assert.deepEqual(requested, [32]);
  assert.deepEqual(seed, hmac(Buffer.alloc(32, 7), DIGEST_A));
  assert.deepEqual(createSeed(undefined, fixedBytes(7)), hmac(Buffer.alloc(32, 7), ''));
});

test('the stream is big-endian words of HMAC-SHA256(seed, block counter)', () => {
  const seed = Buffer.alloc(32, 3);
  const next = createRandomStream(seed);
  const actual = Array.from({ length: 20 }, () => next());

  const expected = [];
  for (let block = 0; expected.length < 20; block += 1) {
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(block));
    const bytes = hmac(seed, counter);
    for (let offset = 0; offset < 32 && expected.length < 20; offset += 4) expected.push(bytes.readUInt32BE(offset));
  }
  assert.deepEqual(actual, expected);
});

test('words that would bias the result are rejected', () => {
  const words = [0xffffffff, 4294967290, 4294967289];
  // 2^32 is not a multiple of 10: only words below 4294967290 are usable.
  assert.equal(randomInt(() => words.shift(), 10), 9);
  assert.equal(words.length, 0);
});

test('randomInt refuses ranges it cannot serve without bias', () => {
  for (const bad of [0, -1, 1.5, 2 ** 32 + 1, NaN]) {
    assert.throws(() => randomInt(() => 0, bad), RangeError, String(bad));
  }
});

test('shuffle returns a permutation and leaves the input alone', () => {
  const input = [...deck];
  const result = createShuffler({ randomBytes: fixedBytes(1) }).shuffle(input);
  assert.deepEqual(input, deck);
  assert.notDeepEqual(result, deck);
  assert.deepEqual([...result].sort((a, b) => a - b), deck);
  assert.deepEqual(shuffle([], () => 0), []);
});

test('the same server bytes and entropy reproduce a draw', () => {
  const draw = (entropy, fill) => createShuffler({ entropy, randomBytes: fixedBytes(fill) }).shuffle(deck);
  assert.deepEqual(draw(DIGEST_A, 1), draw(DIGEST_A, 1));
  assert.notDeepEqual(draw(DIGEST_A, 1), draw(DIGEST_B, 1), 'entropy changes the order');
});

test('chosen entropy cannot steer the cards: the server bytes decide', () => {
  const orders = new Set(Array.from({ length: 50 }, () => createShuffler({ entropy: DIGEST_A }).shuffle(deck).join()));
  assert.equal(orders.size, 50);
});

test('every card reaches every position about equally often', () => {
  const size = 6;
  const rounds = 60000;
  // A fixed seed keeps this deterministic.
  const shuffler = createShuffler({ randomBytes: fixedBytes(9) });
  const counts = Array.from({ length: size }, () => new Array(size).fill(0));
  for (let round = 0; round < rounds; round += 1) {
    shuffler.shuffle([0, 1, 2, 3, 4, 5]).forEach((card, position) => { counts[card][position] += 1; });
  }
  const expected = rounds / size;
  for (const row of counts) {
    for (const count of row) assert.ok(Math.abs(count - expected) < expected * 0.05, `${count} vs ${expected}`);
  }
});

test('coin flips come from the same stream and land both ways', () => {
  const flips = (fill) => {
    const shuffler = createShuffler({ randomBytes: fixedBytes(fill) });
    return Array.from({ length: 4000 }, () => shuffler.coinFlip());
  };
  assert.deepEqual(flips(2), flips(2));
  const heads = flips(2).filter(Boolean).length;
  assert.ok(heads > 1800 && heads < 2200, `${heads} heads`);
});

test('a draw, including reversals, is fully determined by its shuffler', () => {
  const draw = () => drawSpread('hexagram', createShuffler({ entropy: DIGEST_A, randomBytes: fixedBytes(4) }));
  assert.deepEqual(draw(), draw());
  const cards = drawCards('tarot', 78, createShuffler({ randomBytes: fixedBytes(4) }));
  assert.equal(new Set(cards.map((card) => card.name)).size, 78);
  assert.ok(cards.some((card) => card.reversed) && cards.some((card) => !card.reversed));
});

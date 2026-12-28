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
const { dealCards, drawProof } = serverRequire('./domain/shuffle/deal');
const { SPREADS } = serverRequire('./data/spreads');
const { drawCards, drawSingle, drawSpread } = serverRequire('./services/cardService');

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

test('chances come from the same stream and land both ways', () => {
  const flips = (fill) => {
    const shuffler = createShuffler({ randomBytes: fixedBytes(fill) });
    return Array.from({ length: 4000 }, () => shuffler.chance(0.5));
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

/** Pearson's chi-square of observed counts against one expected count. */
const chiSquare = (counts, expected) => counts.reduce((sum, count) => sum + (count - expected) ** 2 / expected, 0);

// Every statistical test below uses a fixed seed, so it cannot fail by chance.
// The limits are the 99.9% points of chi-square for the degrees of freedom named.
test('all 24 orders of four cards are equally likely', () => {
  const rounds = 48000;
  const shuffler = createShuffler({ randomBytes: fixedBytes(11) });
  const orders = new Map();
  for (let round = 0; round < rounds; round += 1) {
    const order = shuffler.shuffle([0, 1, 2, 3]).join('');
    orders.set(order, (orders.get(order) || 0) + 1);
  }
  assert.equal(orders.size, 24);
  const statistic = chiSquare([...orders.values()], rounds / 24);
  assert.ok(statistic < 49.73, `chi-square ${statistic}, 23 degrees of freedom`);
});

test('each of the 78 cards is equally likely on top, with and without a cut', () => {
  const rounds = 7800;
  for (const cut of [false, true]) {
    const shuffler = createShuffler({ randomBytes: fixedBytes(12) });
    const counts = new Array(78).fill(0);
    for (let round = 0; round < rounds; round += 1) counts[dealCards(deck, 1, shuffler, { cut }).dealt[0].card] += 1;
    const statistic = chiSquare(counts, rounds / 78);
    assert.ok(statistic < 121.1, `cut ${cut}: chi-square ${statistic}, 77 degrees of freedom`);
  }
});

test('the cut point is uniform and always a real cut', () => {
  const rounds = 35000;
  const shuffler = createShuffler({ randomBytes: fixedBytes(13) });
  const counts = new Array(36).fill(0);
  for (let round = 0; round < rounds; round += 1) counts[shuffler.cutPoint(36)] += 1;
  assert.equal(counts[0], 0);
  const statistic = chiSquare(counts.slice(1), rounds / 35);
  assert.ok(statistic < 65.25, `chi-square ${statistic}, 34 degrees of freedom`);
  assert.equal(shuffler.cutPoint(1), 0);
});

test('a cut moves the top of the pack to the bottom', () => {
  const uncut = createShuffler({ randomBytes: fixedBytes(5) }).shuffle(deck);
  const { cutPoint, dealt } = dealCards(deck, 78, createShuffler({ randomBytes: fixedBytes(5) }), { cut: true });
  assert.ok(cutPoint >= 1 && cutPoint <= 77);
  assert.deepEqual(dealt.map(({ card }) => card), [...uncut.slice(cutPoint), ...uncut.slice(0, cutPoint)]);
});

test('reversals follow the probability asked for', () => {
  const rounds = 40000;
  for (const probability of [0.1, 0.3, 0.5, 0.75]) {
    const shuffler = createShuffler({ randomBytes: fixedBytes(14) });
    let reversed = 0;
    for (let round = 0; round < rounds; round += 1) reversed += shuffler.chance(probability) ? 1 : 0;
    const deviation = Math.sqrt(rounds * probability * (1 - probability));
    assert.ok(Math.abs(reversed - rounds * probability) < 3.3 * deviation, `${reversed} of ${rounds} at ${probability}`);
  }
  const all = (reversedProbability) => dealCards(deck, 78, createShuffler(), { reversedProbability }).dealt;
  assert.ok(all(0).every(({ isReversed }) => !isReversed));
  assert.ok(all(1).every(({ isReversed }) => isReversed));
  for (const bad of [-0.1, 1.1, NaN, '0.5', null]) assert.throws(() => all(bad), RangeError, String(bad));
});

test('a deal never repeats a card and never changes the deck', () => {
  const before = [...deck];
  for (let round = 0; round < 500; round += 1) {
    const { dealt } = dealCards(deck, 78, createShuffler(), { cut: round % 2 === 0 });
    assert.equal(new Set(dealt.map(({ card }) => card)).size, 78);
  }
  assert.deepEqual(deck, before);
  for (const bad of [0, -1, 1.5, 79]) assert.throws(() => dealCards(deck, bad, createShuffler()), RangeError, String(bad));
  assert.throws(() => dealCards([1, 1], 1, createShuffler()), /same card twice/);
});

test('a spread names card, orientation and position for every place', () => {
  for (const [key, spread] of Object.entries(SPREADS)) {
    const { deck: pack, cards } = drawSpread(key, createShuffler(), { cut: true, reversedProbability: 1 });
    assert.deepEqual(cards.map((entry) => entry.positionIndex), spread.positions.map((_, index) => index));
    assert.deepEqual(cards.map((entry) => entry.position), spread.positions);
    assert.equal(new Set(cards.map((entry) => entry.cardId)).size, spread.cardCount);
    for (const entry of cards) {
      assert.ok(entry.positionMeaning, `${key} ${entry.position}`);
      assert.equal(entry.isReversed, pack === 'tarot', 'only tarot has reversals');
      assert.equal(!!entry.card.reversed, entry.isReversed);
    }
  }
  assert.throws(() => drawSpread('nope'), /Unknown spread/);
});

test('a single card has the same fields on the position Draw', () => {
  const { deck: pack, cards: [entry, ...others] } = drawSingle('playing_cards', createShuffler());
  assert.equal(pack, 'playing_cards');
  assert.equal(others.length, 0);
  assert.match(entry.cardId, /^playing_(hearts|diamonds|clubs|spades)_\w+$/);
  assert.deepEqual([entry.position, entry.positionIndex, entry.isReversed], ['Draw', 0, false]);
  assert.ok(entry.positionMeaning);
});

test('the proof holds the seed, its hash and how the cards were dealt', () => {
  const seed = createSeed(DIGEST_A, fixedBytes(4));
  const shuffler = createShuffler({ entropy: DIGEST_A, randomBytes: fixedBytes(4) });
  assert.deepEqual(drawProof(shuffler), {
    version: 1,
    seed: seed.toString('hex'),
    seedHash: crypto.createHash('sha256').update(seed).digest('hex'),
    reversedProbability: 0.5,
    cut: false,
  });
  const { reversedProbability, cut } = drawProof(shuffler, { reversedProbability: 0.3, cut: true });
  assert.deepEqual([reversedProbability, cut], [0.3, true]);
  assert.notEqual(drawProof(createShuffler()).seed, drawProof(createShuffler()).seed);
});

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createDeckCache, deckForType } from '../../client/features/draw/art/deckCache';
import { resolveCardArtDescriptor } from '../../client/features/draw/art/resolver';

// Compiled to client/.test-dist/tests/client.
const CLIENT = path.resolve(__dirname, '../../..');

test('a deck is loaded once, shared by everyone asking, and then available at once', async () => {
  let loads = 0;
  const cache = createDeckCache({ tarot: async () => { loads += 1; return { card: loads }; } });
  assert.equal(cache.peek('tarot'), undefined);
  const [first, second] = await Promise.all([cache.load('tarot'), cache.load('tarot')]);
  assert.equal(first, second);
  assert.deepEqual(cache.peek('tarot'), { card: 1 });
  await cache.load('tarot');
  assert.equal(loads, 1);
});

test('a deck that failed to load is tried again', async () => {
  let attempts = 0;
  const cache = createDeckCache({
    tarot: async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('offline');
      return 'art';
    },
  });
  await assert.rejects(cache.load('tarot'), /offline/);
  assert.equal(cache.peek('tarot'), undefined);
  assert.equal(await cache.load('tarot'), 'art');
});

test('each reading type asks for the deck the server deals from', () => {
  // Mirrors SPREAD_DECK in server/services/cardService.js.
  const expected = {
    tarot: 'tarot', playing_cards: 'playing', lenormand_pair: 'lenormand', gypsy_cross: 'playing',
    holy_triangle: 'tarot', hexagram: 'tarot', solomon_star: 'tarot', seven_planets: 'tarot',
    astrology_natal: null, astrology_transit: null, astrology_synastry: null,
  };
  for (const [type, deck] of Object.entries(expected)) assert.equal(deckForType(type), deck, type);
});

const SERVER = path.join(CLIENT, '../server/services/cardService.js');

test('the expected spreads are still the server\'s', () => {
  const block = readFileSync(SERVER, 'utf8').match(/SPREAD_DECK = \{([^}]*)\}/)![1];
  const spreads = [...block.matchAll(/(\w+): '(\w+)'/g)].map(([, spread, deck]) => [spread, deck]);
  assert.equal(spreads.length, 6);
  for (const [spread, deck] of spreads) {
    assert.equal(deckForType(spread), deck.startsWith('playing') ? 'playing' : deck, spread);
  }
});

for (const [deck, folder] of [['tarot', 'tarot'], ['playing', 'playing'], ['lenormand', 'lenormand']] as const) {
  test(`the ${deck} manifest imports every ${deck} image under its own name`, () => {
    const source = readFileSync(path.join(CLIENT, `features/draw/art/decks/${deck}.ts`), 'utf8');
    const imports = new Map(
      [...source.matchAll(/import (\w+) from '@\/app\/assets\/images\/(\w+)\/([\w-]+)\.webp';/g)]
        .map(([, name, from, file]) => {
          assert.equal(from, folder, file);
          return [name, file];
        }),
    );
    const entries = [...source.matchAll(/^\s+'?([\w-]+)'?: (\w+),$/gm)];
    for (const [, key, name] of entries) assert.equal(imports.get(name), key, key);

    // Card backs are not dealt, so they are not in a manifest.
    const files = readdirSync(path.join(CLIENT, `app/assets/images/${folder}`))
      .map((file) => file.replace('.webp', '')).filter((file) => file !== 'CardBacks');
    assert.deepEqual(entries.map(([, key]) => key).sort(), files.sort());
  });
}

test('every Lenormand number resolves to a file in its manifest', () => {
  const source = readFileSync(path.join(CLIENT, 'features/draw/art/decks/lenormand.ts'), 'utf8');
  for (let n = 1; n <= 36; n += 1) {
    const art = resolveCardArtDescriptor({ name: 'x', meaning: 'x', n })!;
    assert.ok(source.includes(`'${art.key}':`) || source.includes(` ${art.key}:`), art.key);
  }
});

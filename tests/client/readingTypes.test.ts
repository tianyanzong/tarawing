import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { READING_CATEGORIES, READING_TYPES } from '../../client/lib/readingTypes';

// Compiled to client/.test-dist/tests/client.
const server = require(path.resolve(__dirname, '../../../../server/domain/readingTypes.js')) as {
  READING_TYPES: Record<string, { name: string; category: string; deck?: string }>;
  READING_CATEGORIES: Record<string, { name: string }>;
};

/** The site shows one set of playing cards, whichever pack the server deals from. */
const shownDeck = (deck?: string) => (deck?.startsWith('playing_cards') ? 'playing' : deck ?? null);

test('the site and the server name the same reading types, categories and decks', () => {
  const expected = Object.fromEntries(Object.entries(server.READING_TYPES).map(
    ([type, { name, category, deck }]) => [type, { name, category, deck: shownDeck(deck) }],
  ));
  assert.deepEqual(READING_TYPES, expected);
});

test('the site and the server name the same price categories, in the same order', () => {
  const expected = Object.entries(server.READING_CATEGORIES).map(([category, { name }]) => [category, name]);
  assert.deepEqual(Object.entries(READING_CATEGORIES), expected);
});

import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

// Compiled to client/.test-dist/tests/client.
const CLIENT = path.resolve(__dirname, '../../..');

function sources(directory: string): string[] {
  const root = path.join(CLIENT, directory);
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const relative = `${directory}/${entry.name}`;
    if (entry.isDirectory()) return sources(relative);
    return /\.tsx?$/.test(entry.name) ? [relative] : [];
  });
}

const read = (file: string) => readFileSync(path.join(CLIENT, file), 'utf8');
const ALL = ['app', 'components', 'features', 'lib', 'state'].flatMap(sources);
const matching = (pattern: RegExp, files = ALL) => files.filter((file) => pattern.test(read(file)));

test('components/ holds only the shared site chrome', () => {
  assert.deepEqual(
    sources('components').sort(),
    ['components/BrandLogo.tsx', 'components/Footer.tsx', 'components/Nav.tsx'],
  );
});

test('card art belongs to the draw feature', () => {
  assert.deepEqual(sources('lib').filter((file) => /cardArt/i.test(file)), []);
  assert.ok(existsSync(path.join(CLIENT, 'features/draw/art/resolver.ts')));
});

test('only lib/api.ts calls fetch', () => {
  assert.deepEqual(matching(/\bfetch\(/), ['lib/api.ts']);
});

test('only the store reaches sessionStorage', () => {
  assert.deepEqual(matching(/sessionStorage/).sort(), ['state/persist.ts', 'state/sessionStore.tsx']);
});

test('shared code never imports a page', () => {
  const shared = ALL.filter((file) => !file.startsWith('app/'));
  assert.deepEqual(matching(/from '@\/app\/(?!assets\/)/, shared), []);
});

test('card art manifests are only reached through the loader', () => {
  assert.deepEqual(matching(/['/](?:art\/)?decks\//), ['features/draw/art/load.ts']);
});

test('stylesheets fetch nothing from other sites', () => {
  assert.doesNotMatch(read('app/globals.css'), /@import url|url\(['"]?https?:/);
});

test('the reducer and persistence do not depend on React', () => {
  assert.deepEqual(matching(/from 'react'/, ['state/reducer.ts', 'state/persist.ts']), []);
});

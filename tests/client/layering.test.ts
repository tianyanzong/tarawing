import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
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

// The header logo exists twice. Whoever replaces the artwork has to make both;
// docs/ARCHITECTURE_REVIEW.md gives the command. Then record the new checksum.
test('the AVIF logo was made from the current WebP logo', () => {
  const images = path.join(CLIENT, 'app/assets/images');
  const checksum = createHash('sha256').update(readFileSync(path.join(images, 'logo-horizontal.webp'))).digest('hex');
  assert.equal(checksum, '44f6c0000a93c5970035621abefc165e29aaf11dac7f9ce3373253af273ba099');
  assert.ok(statSync(path.join(images, 'logo-horizontal.avif')).size < 60_000);
});

test('the reducer and persistence do not depend on React', () => {
  assert.deepEqual(matching(/from 'react'/, ['state/reducer.ts', 'state/persist.ts']), []);
});

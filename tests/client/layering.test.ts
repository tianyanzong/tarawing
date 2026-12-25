import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { PREVIEW_COLOURS } from '../../client/features/share/previewColours';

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
// Values known only while the page runs: a bar's length, a card's turn in the row, a picture's shape.
const INLINE_STYLES = [
  'app/admin/(dashboard)/visitors/page.tsx', 'features/draw/components/CardDisplay.tsx',
  'features/draw/components/CardImage.tsx', 'features/draw/components/ShuffleRitual.tsx',
];
/** Made into a picture on the server, where no stylesheet reaches. */
const SERVER_PICTURE = 'features/share/SharePreview.tsx';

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

test('the share picture uses the colours of the site', () => {
  const css = read('app/globals.css');
  for (const [name, value] of Object.entries(PREVIEW_COLOURS)) {
    assert.equal(value.toLowerCase(), new RegExp(`--${name}: (#[0-9A-Fa-f]{6});`).exec(css)?.[1].toLowerCase(), name);
  }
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

test('an order is paid through one payment flow', () => {
  assert.deepEqual(matching(/\/submit-payment/), ['features/payment/usePaymentFlow.ts']);
  assert.deepEqual(matching(/\/checkout`/), ['features/payment/useCardCheckout.ts']);
  assert.deepEqual(matching(/useCardCheckout\(\)/).sort(), ['features/payment/useCardCheckout.ts', 'features/payment/usePaymentFlow.ts']);
  assert.ok(existsSync(path.join(CLIENT, 'features/payment/PaymentDialog.tsx')));
});

test('cards are drawn through one hook', () => {
  assert.deepEqual(matching(/useDrawEntropy\(\)/).sort(), ['features/draw/useCardDraw.ts', 'features/draw/useDrawEntropy.ts']);
  assert.deepEqual(matching(/<ShuffleRitual/), ['features/draw/components/CardDrawPanel.tsx']);
});

test('the chart forms share one shell and one idea of today', () => {
  assert.deepEqual(matching(/function localToday/), ['features/astrology/useToday.ts']);
  assert.deepEqual(matching(/<ReportFlow/, sources('features/astrology')), ['features/astrology/ChartFormShell.tsx']);
});

test('who is signed in is known only to lib/authStorage.ts', () => {
  assert.deepEqual(matching(/localStorage/), ['lib/authStorage.ts']);
});

test('the site settings are asked for in one place', () => {
  assert.deepEqual(matching(/api\.get<[^(]*\('\/api\/settings'/), ['lib/siteSettings.ts']);
});

test('looks are in app/globals.css, not in the pages', () => {
  const uses = ALL.filter((file) => file !== SERVER_PICTURE)
    .flatMap((file) => (read(file).match(/\bstyle=/g) ?? []).map(() => file));
  assert.deepEqual(uses.sort(), INLINE_STYLES);
});

test('reading types and categories are listed once', () => {
  assert.deepEqual(matching(/holy_triangle: |'tarot', 'astrology', 'spreads'/), ['lib/readingTypes.ts']);
});

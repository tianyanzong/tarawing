'use strict';
// Enforces the dependency direction: routes -> services -> repositories.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..', 'server');

function sources(directory) {
  return fs.readdirSync(path.join(root, directory), { recursive: true })
    .filter((file) => file.endsWith('.js'))
    .map((file) => path.join(directory, file));
}

const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const requiresOf = (file) => [...read(file).matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]);

function assertNoRequire(directory, forbidden) {
  for (const file of sources(directory)) {
    for (const dependency of requiresOf(file)) {
      assert.ok(!forbidden.test(dependency), `${file} must not require ${dependency}`);
    }
  }
}

test('routes only talk HTTP: no database, repositories or SQL', () => {
  assert.ok(sources('routes').length > 0);
  assertNoRequire('routes', /(^|\/)(db|repositories)(\/|$)/);
  for (const file of sources('routes')) {
    assert.doesNotMatch(read(file), /\b(SELECT .+ FROM|INSERT INTO|UPDATE \w+ SET|DELETE FROM)\b/, file);
  }
});

test('services know nothing about Express, routes or middlewares', () => {
  assertNoRequire('services', /^express$|(^|\/)(routes|middlewares)(\/|$)/);
});

test('services keep SQL in repositories', () => {
  // These predate the split and own their tables' SQL.
  const existing = new Set(['auditService.js', 'authTokenService.js'].map((f) => path.join('services', f)));
  for (const file of sources('services').filter((f) => !existing.has(f))) {
    assert.doesNotMatch(read(file), /\b(SELECT .+ FROM|INSERT INTO|UPDATE \w+ SET|DELETE FROM)\b/, file);
  }
});

test('repositories depend on nothing above them', () => {
  assertNoRequire('repositories', /(^|\/)(services|routes|middlewares)(\/|$)/);
});

test('domain code is pure: only Node built-ins and its own files', () => {
  assert.ok(sources('domain').length > 0);
  for (const file of sources('domain')) {
    for (const dependency of requiresOf(file)) {
      const resolved = dependency.startsWith('.') ? path.join(path.dirname(file), dependency) : null;
      // Two pure-calculation libraries, each wrapped in exactly one file.
      const wrapper = {
        'astronomy-engine': 'ephemeris.js', '@photostructure/tz-lookup': 'zoneLookup.js',
      }[dependency];
      const isWrapped = !!wrapper && file === path.join('domain', 'astrology', wrapper);
      // The ephemeris table is binary, so it cannot be required like the other data files.
      const readsTable = dependency === 'node:fs' && file === path.join('domain', 'astrology', 'ephemerisTable.js');
      const allowed = ['node:crypto', 'node:path'].includes(dependency) || readsTable || isWrapped
        || (resolved !== null && resolved.startsWith('domain'));
      assert.ok(allowed, `${file} must not require ${dependency}`);
    }
  }
});

test('server.js only boots the app', () => {
  assert.doesNotMatch(read('server.js'), /\bapp\.(get|post|put|delete|use)\(/);
});

// Builds server/domain/astrology/data/historicalZones.json from the tz database (public domain).
// Node's own time zone data gives several countries the pre-1970 history of a neighbour (the
// Netherlands that of Belgium, Sweden that of Germany). The tz project keeps their own history in
// a separate file, "backzone". Compile it for the zones of zone.tab only, because the project
// itself doubts many of the others (Harbin, Chongqing):
//   make PACKRATDATA=backzone PACKRATLIST=zone.tab TOPDIR=/tmp/tz install     (Linux)
//   node scripts/build-historical-zones.mjs /tmp/tz/usr/share/zoneinfo backzone <tz version>
// Only zones that differ are written, up to the last moment they differ. That includes
// corrections of a release newer than the one Node carries. Takes a minute or two.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const [root, backzone, version] = process.argv.slice(2);
if (!version) throw new Error('Usage: node scripts/build-historical-zones.mjs <zoneinfo folder> <backzone file> <tz version>');

/** Offset before the first change, and [second, offset] for each change (TZif, RFC 9636). */
function readZone(file) {
  const bytes = readFileSync(file);
  if (bytes.toString('latin1', 0, 4) !== 'TZif') return null;
  const counts = (at) => [0, 1, 2, 3, 4, 5].map((i) => bytes.readUInt32BE(at + 20 + i * 4));
  // The first block has 32-bit times; the 64-bit one follows it.
  const [isut, isstd, leap, time, type, char] = counts(0);
  const second = 44 + time * 5 + type * 6 + char + leap * 8 + isstd + isut;
  const [, , , times, types] = counts(second);
  const start = second + 44;
  const typesAt = start + times * 9;
  const offsetOf = (index) => bytes.readInt32BE(typesAt + index * 6);
  if (!types) return null;
  const changes = Array.from({ length: times }, (_, i) => [
    Number(bytes.readBigInt64BE(start + i * 8)), offsetOf(bytes[start + times * 8 + i]),
  ]);
  return { first: offsetOf(0), changes };
}

function nodeOffsets(name) {
  const format = new Intl.DateTimeFormat('en-US', { timeZone: name, timeZoneName: 'longOffset' });
  return (second) => {
    const text = format.formatToParts(second * 1000).find((part) => part.type === 'timeZoneName').value;
    const match = /GMT([+-])(\d{2}):(\d{2})(?::(\d{2}))?/.exec(text);
    if (!match) return 0;
    return (match[1] === '-' ? -1 : 1) * (match[2] * 3600 + match[3] * 60 + Number(match[4] || 0));
  };
}

const LIMIT = Date.UTC(1972, 0, 1) / 1000;
// Every zone was on local mean time before this.
const EARLIEST = Date.UTC(1840, 0, 1) / 1000;
const STEP = 25 * 86400;

const zones = {};
const sameAs = {};
const seen = new Map();
const names = readdirSync(root, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
  .filter((name) => /^[A-Z]/.test(name) && !/^(posix|right)\//.test(name))
  .sort((a, b) => b.includes('/') - a.includes('/') || a.localeCompare(b));

for (const name of names) {
  let zone;
  let known;
  try { zone = readZone(path.join(root, name)); known = nodeOffsets(name); } catch { continue; }
  if (!zone) continue;
  const offsetAt = (second) => zone.changes.findLast(([from]) => from <= second)?.[1] ?? zone.first;
  // Both sides of every change, and some weeks apart in between, where only Node may change.
  const moments = zone.changes.flatMap(([from]) => [from - 1, from]);
  for (let second = EARLIEST; second < LIMIT; second += STEP) moments.push(second);
  const different = moments.filter((second) => second >= EARLIEST && second < LIMIT && offsetAt(second) !== known(second));
  if (!different.length) continue;
  const last = Math.max(...different);
  // The first change after the last difference; from there on Node is right.
  const until = zone.changes.find(([from]) => from > last)?.[0] ?? LIMIT;
  const entry = {
    until,
    first: zone.first,
    changes: zone.changes.filter(([from], i, all) => from < until && (i === 0 ? zone.first : all[i - 1][1]) !== all[i][1]),
  };
  const key = JSON.stringify(entry);
  if (seen.has(key)) sameAs[name] = seen.get(key);
  else { seen.set(key, name); zones[name] = entry; }
}

// Other names: those the backzone file links (the compiled files leave these links out), and
// those Node treats as one of the zones above.
for (const [, target, name] of readFileSync(backzone, 'utf8').matchAll(/^Link\s+(\S+)\s+(\S+)/gm)) {
  if (zones[target] && !zones[name]) sameAs[name] = target;
}
const resolved = (name) => new Intl.DateTimeFormat('en-US', { timeZone: name }).resolvedOptions().timeZone;
const byResolved = new Map(Object.keys(zones).map((name) => [resolved(name), name]));
for (const name of [...names, ...Intl.supportedValuesOf('timeZone')]) {
  if (zones[name] || sameAs[name]) continue;
  try {
    const target = byResolved.get(resolved(name));
    if (target) sameAs[name] = target;
  } catch { /* a file that Node does not know as a zone */ }
}

const line = ([name, value]) => `    ${JSON.stringify(name)}: ${JSON.stringify(value)}`;
const block = (object) => `{\n${Object.entries(object).map(line).join(',\n')}\n  }`;
writeFileSync(
  new URL('../server/domain/astrology/data/historicalZones.json', import.meta.url),
  `{\n  "source": "tz database ${version}, zones of zone.tab with backzone (public domain)",\n  "zones": ${block(zones)},\n  "sameAs": ${block(sameAs)}\n}\n`,
);
console.log(`${Object.keys(zones).length} zones and ${Object.keys(sameAs).length} other names differ from Node ${process.version} (tz ${process.versions.tz})`);
console.log(Object.entries(zones).map(([name, zone]) => `${name} until ${new Date(zone.until * 1000).toISOString().slice(0, 10)}`).join('; '));

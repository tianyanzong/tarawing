// Builds server/assets/places.tsv.gz from the GeoNames dump (CC BY 4.0, geonames.org).
//   node scripts/build-places.mjs cities5000.txt admin1CodesASCII.txt
// Rows are kept in order of population, largest first, so a search can stop early.
// Columns: name, ASCII name, country code, state or province, latitude, longitude,
// IANA time zone, Chinese names joined with "|".
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const [cities, admin1] = process.argv.slice(2);
if (!cities || !admin1) throw new Error('Usage: node scripts/build-places.mjs <citiesNNNN.txt> <admin1CodesASCII.txt>');

const states = new Map(readFileSync(admin1, 'utf8').split('\n').filter(Boolean).map((line) => {
  const [code, name] = line.split('\t');
  return [code, name];
}));
const han = /^[㐀-鿿]+$/u;
const rows = readFileSync(cities, 'utf8').split('\n').filter(Boolean).map((line) => line.split('\t'));
rows.sort((a, b) => Number(b[14]) - Number(a[14]));

const text = rows.map((c) => [
  c[1], c[2] === c[1] ? '' : c[2], c[8], states.get(`${c[8]}.${c[10]}`) || '',
  Number(c[4]).toFixed(3), Number(c[5]).toFixed(3), c[17], [...new Set(c[3].split(',').filter((n) => han.test(n)))].join('|'),
].join('\t')).join('\n');

writeFileSync(new URL('../server/assets/places.tsv.gz', import.meta.url), gzipSync(text, { level: 9 }));
console.log(`${rows.length} places`);

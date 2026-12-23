'use strict';
// Searching a list of cities (GeoNames, CC BY 4.0). Pure: the caller supplies the text.
const { isValidTimeZone } = require('./astrology/timezone');

const countryNames = new Intl.DisplayNames('en', { type: 'region' });
const countryName = (code) => {
  try {
    return countryNames.of(code) || code;
  } catch {
    return code;
  }
};
/** Remembers answers: the list names few countries and zones, each many times. */
const remember = (work) => {
  const known = new Map();
  return (key) => {
    if (!known.has(key)) known.set(key, work(key));
    return known.get(key);
  };
};

/** Lower case with accents removed, so "São" and "sao" are the same. */
const fold = (text) => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
const wordsOf = (name) => name.split(/[\s\-'’./]+/).filter(Boolean);

/**
 * Prepares the list, one line at a time so the caller can pause. Lines are expected
 * largest place first: name, ASCII name, country code, state, latitude, longitude,
 * time zone, Chinese names.
 */
function createIndexer() {
  const rows = [];
  // Rows by the first one and first two letters of each name and word, in list order.
  const byStart = new Map();
  const countryOf = remember(countryName);
  const isKnownZone = remember(isValidTimeZone);

  function add(line) {
    if (!line) return;
    const [name, ascii, countryCode, state, latitude, longitude, zone, chinese] = line.split('\t');
    const names = [name, ascii, ...(chinese ? chinese.split('|') : [])].filter(Boolean).map(fold);
    const country = countryOf(countryCode);
    const words = [...new Set(names.flatMap(wordsOf))];
    const position = rows.length;
    for (const start of new Set([...names, ...words].flatMap((word) => [word.slice(0, 1), word.slice(0, 2)]))) {
      if (!byStart.has(start)) byStart.set(start, []);
      byStart.get(start).push(position);
    }
    rows.push({
      names: [...new Set(names)],
      words,
      state: fold(state || ''),
      country: fold(country),
      place: {
        name, state: state || null, country, countryCode,
        label: [name, state, country].filter(Boolean).join(', '),
        latitude: Number(latitude),
        longitude: Number(longitude),
        // A zone this server cannot use is left for it to work out from the coordinates.
        timeZone: isKnownZone(zone) ? zone : null,
      },
    });
  }

  return { add, finish: () => ({ rows, byStart, size: rows.length }) };
}

function indexPlaces(text) {
  const indexer = createIndexer();
  text.split('\n').forEach(indexer.add);
  return indexer.finish();
}

// 0 for the whole name, 1 for its start, 2 for the start of one of its words.
function score(row, query) {
  let best = null;
  for (const name of row.names) {
    const value = name === query ? 0 : name.startsWith(query) ? 1 : null;
    if (value !== null && (best === null || value < best)) best = value;
  }
  if (best === null && row.words.some((word) => word.startsWith(query))) best = 2;
  return best;
}

/** At most `limit` places for what was typed; "city, state or country" narrows it. */
function searchPlaces(index, query, limit = 8) {
  const [first = '', hint = ''] = String(query || '').split(',');
  const wanted = fold(first);
  const narrow = fold(hint);
  if (!wanted) return [];
  const found = [];
  for (const position of index.byStart.get(wanted.slice(0, 2)) || []) {
    const row = index.rows[position];
    if (narrow && !row.state.startsWith(narrow) && !row.country.startsWith(narrow)) continue;
    const value = score(row, wanted);
    if (value !== null) found.push([value, position, row.place]);
  }
  // Equal scores keep the list's order, which is by size.
  found.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return found.slice(0, limit).map((entry) => entry[2]);
}

module.exports = { createIndexer, indexPlaces, searchPlaces };

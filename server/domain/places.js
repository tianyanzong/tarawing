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

/** Lower case with accents removed, so "São" and "sao" are the same. */
const fold = (text) => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
const wordsOf = (name) => name.split(/[\s\-'’./]+/).filter(Boolean);

/**
 * Prepares the list once. Rows are expected largest first:
 * name, ASCII name, country code, state, latitude, longitude, time zone, Chinese names.
 */
function indexPlaces(text) {
  const rows = [];
  for (const line of text.split('\n')) {
    if (!line) continue;
    const [name, ascii, countryCode, state, latitude, longitude, zone, chinese] = line.split('\t');
    const names = [name, ascii, ...(chinese ? chinese.split('|') : [])].filter(Boolean).map(fold);
    const country = countryName(countryCode);
    rows.push({
      names: [...new Set(names)],
      words: [...new Set(names.flatMap(wordsOf))],
      state: fold(state || ''),
      country: fold(country),
      place: {
        name, state: state || null, country, countryCode,
        label: [name, state, country].filter(Boolean).join(', '),
        latitude: Number(latitude),
        longitude: Number(longitude),
        // A zone this server cannot use is left for it to work out from the coordinates.
        timeZone: isValidTimeZone(zone) ? zone : null,
      },
    });
  }
  return { rows, size: rows.length };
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
  index.rows.forEach((row, position) => {
    if (narrow && !row.state.startsWith(narrow) && !row.country.startsWith(narrow)) return;
    const value = score(row, wanted);
    if (value !== null) found.push([value, position, row.place]);
  });
  // Equal scores keep the list's order, which is by size.
  found.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return found.slice(0, limit).map((entry) => entry[2]);
}

module.exports = { indexPlaces, searchPlaces };

'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
// Searching the GeoNames city list for a birthplace.
const assert = require('node:assert/strict');
const test = require('node:test');
const { indexPlaces, searchPlaces } = serverRequire('./domain/places');
const { loadPlaces } = serverRequire('./services/placeService');

// name, ASCII name, country, state, latitude, longitude, zone, Chinese names; largest first.
const SAMPLE = indexPlaces([
  ['London', '', 'GB', 'England', '51.508', '-0.126', 'Europe/London', '伦敦'],
  ['São Paulo', 'Sao Paulo', 'BR', 'São Paulo', '-23.547', '-46.636', 'America/Sao_Paulo', '圣保罗'],
  ['Springfield', '', 'US', 'Illinois', '39.799', '-89.644', 'America/Chicago', ''],
  ['Springfield', '', 'US', 'Missouri', '37.215', '-93.298', 'America/Chicago', ''],
  ['New London', '', 'US', 'Connecticut', '41.356', '-72.099', 'America/New_York', ''],
  ['Londonderry', '', 'GB', 'Northern Ireland', '54.998', '-7.307', 'Not/AZone', ''],
  ['Chengdu', '', 'CN', 'Sichuan', '30.667', '104.067', 'Asia/Shanghai', '天府|成都|成都市'],
].map((row) => row.join('\t')).join('\n'));

const find = (query, limit) => searchPlaces(SAMPLE, query, limit).map((place) => place.label);

test('an exact name comes before a longer one, then the larger place first', () => {
  assert.deepEqual(find('london'), [
    'London, England, United Kingdom',
    'Londonderry, Northern Ireland, United Kingdom',
    'New London, Connecticut, United States',
  ]);
});

test('accents, case and the ASCII spelling all find a place', () => {
  assert.equal(find('SAO paulo')[0], 'São Paulo, São Paulo, Brazil');
  assert.equal(find('são')[0], 'São Paulo, São Paulo, Brazil');
});

test('a Chinese name finds the city', () => {
  assert.equal(find('成都')[0], 'Chengdu, Sichuan, China');
  assert.equal(find('成')[0], 'Chengdu, Sichuan, China');
});

test('a state or country after a comma picks between places of one name', () => {
  assert.deepEqual(find('springfield, mis'), ['Springfield, Missouri, United States']);
  assert.deepEqual(find('london, united k'), ['London, England, United Kingdom', 'Londonderry, Northern Ireland, United Kingdom']);
});

test('a place comes with coordinates, and only a zone this server knows', () => {
  const [place] = searchPlaces(SAMPLE, 'chengdu');
  assert.deepEqual(
    [place.latitude, place.longitude, place.timeZone, place.countryCode],
    [30.667, 104.067, 'Asia/Shanghai', 'CN'],
  );
  assert.equal(searchPlaces(SAMPLE, 'londonderry')[0].timeZone, null);
});

test('the list is capped, and nothing matches nothing', () => {
  assert.equal(find('london', 2).length, 2);
  assert.deepEqual(find('zzzz'), []);
  assert.deepEqual(find('   '), []);
});

test('the bundled list holds the cities people are born in', async () => {
  const places = await loadPlaces();
  assert.ok(places.size > 60000);
  const [place] = searchPlaces(places, 'chengdu');
  assert.equal(place.label, 'Chengdu, Sichuan, China');
  assert.equal(searchPlaces(places, '悉尼')[0].countryCode, 'AU');
});

test('the list is prepared in small steps, so other requests are served meanwhile', async () => {
  // A fresh copy of the service: the one above has its list already.
  const file = serverRequire.resolve('./services/placeService');
  delete serverRequire.cache[file];
  // Processor time, not the clock: a busy machine makes a short step look long.
  const spent = () => { const { user, system } = process.cpuUsage(); return (user + system) / 1000; };
  let longest = 0;
  let last = spent();
  const turn = () => { const at = spent(); longest = Math.max(longest, at - last); last = at; };
  const timer = setInterval(turn, 1);
  await serverRequire(file).loadPlaces();
  clearInterval(timer);
  turn();
  // Preparing it in one go took seconds.
  assert.ok(longest < 500, `held the server for ${Math.round(longest)} ms`);
});

test('a search finds what reading the whole list would find', async () => {
  const places = await loadPlaces();
  const fold = (text) => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  for (const query of ['s', 'san', 'new y', 'saint-d', "o'f", '北', '圣保', 'york']) {
    const expected = places.rows
      .map((row, position) => {
        if (row.names.includes(query)) return [0, position, row.place];
        if (row.names.some((name) => name.startsWith(query))) return [1, position, row.place];
        return row.words.some((word) => word.startsWith(query)) ? [2, position, row.place] : null;
      })
      .filter(Boolean).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 8).map((entry) => entry[2].label);
    assert.ok(expected.length, query);
    assert.deepEqual(searchPlaces(places, fold(query)).map((place) => place.label), expected, query);
  }
});

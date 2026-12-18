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

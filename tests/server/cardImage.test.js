'use strict';
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { cardImageKey } = serverRequire('./domain/cardImage');
const { loadCardPictures, renderReportPdf } = serverRequire('./services/pdfService');
const { FULL_DECK } = serverRequire('./data/tarotDeck');
const { LENORMAND_DECK } = serverRequire('./data/lenormandDeck');
const { PLAYING_CARDS_DECK, PLAYING_CARDS_36_DECK } = serverRequire('./data/playingCardsDeck');

const ASSETS = path.join(__dirname, '..', '..', 'server', 'assets', 'cards');

test('every card that can be dealt has a picture for the PDF', () => {
  const missing = [...FULL_DECK, ...LENORMAND_DECK, ...PLAYING_CARDS_DECK, ...PLAYING_CARDS_36_DECK]
    .filter((card) => !cardImageKey(card) || !existsSync(path.join(ASSETS, `${cardImageKey(card)}.jpg`)))
    .map((card) => card.name);
  assert.deepEqual(missing, []);
});

const reading = {
  type: 'holy_triangle',
  question: 'Should I move?',
  created_at: '2026-12-17T00:00:00.000Z',
  detailed_report: 'IN SHORT\nStart with The Star.',
  result_basic: { cards: ['Past', 'Present', 'Future'].map((position, index) => ({
    position, card: { ...FULL_DECK[17 + index], reversed: index === 1 },
  })) },
};

const bytes = (doc) => new Promise((resolve, reject) => {
  const chunks = [];
  doc.on('data', (chunk) => chunks.push(chunk)).on('end', () => resolve(Buffer.concat(chunks))).on('error', reject);
});

test('a card report PDF shows the cards', async () => {
  const pictures = await loadCardPictures(reading);
  assert.deepEqual(pictures.map((picture) => picture.position), ['Past', 'Present', 'Future']);
  const pdf = await bytes(renderReportPdf(reading, 'spreads', 'detail', null, pictures));
  assert.equal(pdf.toString('latin1').split('/Subtype /Image').length - 1, 3);
});

test('a chart report has no card pictures', async () => {
  assert.deepEqual(await loadCardPictures({ type: 'astrology_natal', result_basic: { sun: {} } }), []);
});

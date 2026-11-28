'use strict';
// Pricing and admin-reporting category for each reading type: tarot
// (single-card draws), astrology (natal chart + the Seven Planets bridge
// spread), spreads (the Sacred Layout Engine), transit and synastry.
const CATEGORY_OF_TYPE = {
  tarot: 'tarot',
  lenormand: 'tarot',
  playing_cards: 'tarot',
  astrology_natal: 'astrology',
  astrology_transit: 'transit',
  astrology_synastry: 'synastry',
  seven_planets: 'astrology',
  lenormand_pair: 'spreads',
  holy_triangle: 'spreads',
  gypsy_cross: 'spreads',
  hexagram: 'spreads',
  solomon_star: 'spreads',
};

const CATEGORIES = ['tarot', 'astrology', 'spreads', 'transit', 'synastry'];

function categoryOf(readingType) {
  return CATEGORY_OF_TYPE[readingType] || null;
}

module.exports = { CATEGORY_OF_TYPE, CATEGORIES, categoryOf };

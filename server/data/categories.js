'use strict';
// Pricing and admin-reporting category for each reading type: tarot
// (single-card draws), astrology (natal chart + the Seven Planets bridge
// spread), spreads (the Sacred Layout Engine), transit, synastry and the
// year-ahead forecast.
const CATEGORY_OF_TYPE = {
  tarot: 'tarot',
  lenormand: 'tarot',
  playing_cards: 'tarot',
  astrology_natal: 'astrology',
  astrology_transit: 'transit',
  astrology_synastry: 'synastry',
  astrology_yearly: 'forecast',
  personal_reading: 'personal',
  astrology_relationship: 'relationship',
  seven_planets: 'astrology',
  lenormand_pair: 'spreads',
  holy_triangle: 'spreads',
  gypsy_cross: 'spreads',
  hexagram: 'spreads',
  solomon_star: 'spreads',
};

const CATEGORIES = ['tarot', 'astrology', 'spreads', 'transit', 'synastry', 'forecast', 'personal', 'relationship'];

/** A question a person answers: nothing is drawn, generated or shared. */
const isWrittenByPerson = (readingType) => readingType === 'personal_reading';

function categoryOf(readingType) {
  return CATEGORY_OF_TYPE[readingType] || null;
}

module.exports = { CATEGORY_OF_TYPE, CATEGORIES, categoryOf, isWrittenByPerson };

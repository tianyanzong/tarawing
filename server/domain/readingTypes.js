'use strict';
// The one list of reading types: what each is called, which category prices it,
// and which pack it is dealt from (charts and personal readings have none).
// client/lib/readingTypes.ts is the site's copy; a test keeps the two equal.

// `reportName` is the wording on a PDF, where it differs.
const READING_CATEGORIES = {
  tarot: { name: 'Tarot' },
  astrology: { name: 'Astrology' },
  spreads: { name: 'Spreads', reportName: 'Sacred Layout Spread' },
  transit: { name: 'Transits' },
  synastry: { name: 'Synastry' },
  forecast: { name: 'Year ahead', reportName: 'Year Ahead' },
  personal: { name: 'Personal reading', reportName: 'Personal Reading' },
  relationship: { name: 'Relationship report', reportName: 'Relationship' },
};

const READING_TYPES = {
  astrology_natal: { name: 'Natal chart', category: 'astrology' },
  tarot: { name: 'Tarot card', category: 'tarot', deck: 'tarot' },
  playing_cards: { name: 'Playing card', category: 'tarot', deck: 'playing_cards' },
  lenormand_pair: { name: 'Lenormand Pair', category: 'spreads', deck: 'lenormand' },
  holy_triangle: { name: 'Holy Triangle', category: 'spreads', deck: 'tarot' },
  // Traditionally dealt from a pack of 36, not the full 52.
  gypsy_cross: { name: 'Gypsy Cross', category: 'spreads', deck: 'playing_cards_36' },
  hexagram: { name: 'Hexagram Spread', category: 'spreads', deck: 'tarot' },
  solomon_star: { name: 'Star of Solomon', category: 'spreads', deck: 'tarot' },
  seven_planets: { name: 'Seven Planets', category: 'astrology', deck: 'tarot' },
  astrology_transit: { name: 'Transits', category: 'transit' },
  astrology_synastry: { name: 'Synastry', category: 'synastry' },
  astrology_yearly: { name: 'Year ahead', category: 'forecast' },
  personal_reading: { name: 'Personal reading', category: 'personal' },
  astrology_relationship: { name: 'Relationship report', category: 'relationship' },
  // No longer offered; saved readings of this type stay readable.
  lenormand: { name: 'Lenormand card', category: 'tarot', deck: 'lenormand', retired: true },
};

const CATEGORIES = Object.keys(READING_CATEGORIES);
/** The ones every saved settings row has; the rest were added later. */
const LAUNCH_CATEGORIES = CATEGORIES.slice(0, 3);
/** The types a visitor can ask for. */
const REQUESTED_TYPES = Object.keys(READING_TYPES).filter((type) => !READING_TYPES[type].retired);

const typeOf = (readingType) => (Object.hasOwn(READING_TYPES, readingType) ? READING_TYPES[readingType] : null);
const categoryOf = (readingType) => typeOf(readingType)?.category || null;
const deckOf = (readingType) => typeOf(readingType)?.deck || null;

/** A question a person answers: nothing is drawn, generated or shared. */
const isWrittenByPerson = (readingType) => readingType === 'personal_reading';

module.exports = {
  CATEGORIES, LAUNCH_CATEGORIES, READING_CATEGORIES, READING_TYPES, REQUESTED_TYPES, categoryOf, deckOf, isWrittenByPerson,
};

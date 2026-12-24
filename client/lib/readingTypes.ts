// Every reading type the site knows: its name, the category that prices it and
// the cards shown for it. The server's list is server/domain/readingTypes.js;
// tests/client/readingTypes.test.ts keeps the two equal.
type Deck = 'tarot' | 'playing' | 'lenormand';

export const READING_CATEGORIES = {
  tarot: 'Tarot',
  astrology: 'Astrology',
  spreads: 'Spreads',
  transit: 'Transits',
  synastry: 'Synastry',
  forecast: 'Year ahead',
  personal: 'Personal reading',
  relationship: 'Relationship report',
} as const;

export type ReadingCategory = keyof typeof READING_CATEGORIES;
export const CATEGORY_KEYS = Object.keys(READING_CATEGORIES) as ReadingCategory[];

const type = (name: string, category: ReadingCategory, deck: Deck | null = null) => ({ name, category, deck });

export const READING_TYPES = {
  astrology_natal: type('Natal chart', 'astrology'),
  tarot: type('Tarot card', 'tarot', 'tarot'),
  playing_cards: type('Playing card', 'tarot', 'playing'),
  lenormand_pair: type('Lenormand Pair', 'spreads', 'lenormand'),
  holy_triangle: type('Holy Triangle', 'spreads', 'tarot'),
  gypsy_cross: type('Gypsy Cross', 'spreads', 'playing'),
  hexagram: type('Hexagram Spread', 'spreads', 'tarot'),
  solomon_star: type('Star of Solomon', 'spreads', 'tarot'),
  seven_planets: type('Seven Planets', 'astrology', 'tarot'),
  astrology_transit: type('Transits', 'transit'),
  astrology_synastry: type('Synastry', 'synastry'),
  astrology_yearly: type('Year ahead', 'forecast'),
  personal_reading: type('Personal reading', 'personal'),
  astrology_relationship: type('Relationship report', 'relationship'),
  // No longer offered; saved readings of this type stay readable.
  lenormand: type('Lenormand card', 'tarot', 'lenormand'),
};

export type ReadingType = keyof typeof READING_TYPES;

/** The entry for a type named by the server; undefined for one this page does not know. */
export const readingType = (key: string) => (
  Object.prototype.hasOwnProperty.call(READING_TYPES, key) ? READING_TYPES[key as ReadingType] : undefined
);

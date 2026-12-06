'use strict';
// Standard 52-card deck with one cartomancy meaning per card, in Tarawing's own
// words. Cartomancy has no single canon: these keep the suit areas the site uses
// (Hearts love, Diamonds money, Clubs work, Spades challenge) and were checked
// against the public-domain "Telling Fortunes by Cards" (1914, Project
// Gutenberg 42008). Court cards describe a manner, never a particular person.

// [rank, Hearts, Diamonds, Clubs, Spades]
const MEANINGS = [
  ['A',
    'Home and love: a warm new beginning close to the heart.',
    'An important message or offer about money or commitment.',
    'A fresh venture or letter that opens a door in work.',
    'A significant ending that forces a new chapter.',
  ],
  ['2',
    'A growing bond, a small gift or affection returned.',
    'A partnership or exchange involving money.',
    'A helpful friend or ally, with a minor disappointment to ride out.',
    'A parting or change that brings some tears.',
  ],
  ['3',
    'Warm news soon, and a choice among feelings.',
    'Paperwork or terms to settle before money moves.',
    'Early success and collaboration that widens your options.',
    'Distance, delay or a third factor causing strain.',
  ],
  ['4',
    'An invitation and a settled, if quiet, spell in relationships.',
    'Guarding what you have; a short trip or steady budget.',
    'A work journey or a solid base to build on.',
    'A need for rest and recovery before pushing on.',
  ],
  ['5',
    'A change in affections: new interest or restless feelings.',
    'An improvement in fortune after some movement.',
    'News from elsewhere that shifts your plans.',
    'Quarrels, short tempers and a setback to patch up.',
  ],
  ['6',
    'Kindness from the past and a generous gesture.',
    'An offer about money; look closely at what it repays.',
    'Support in business, possibly borrowed money or help.',
    'Slow going: a delay that asks for patience.',
  ],
  ['7',
    'Indecision of the heart; hopes need testing.',
    'Small money matters and talk that may not be fair.',
    'A caution in business: check before committing.',
    'Anxiety and nagging troubles that drain energy.',
  ],
  ['8',
    'Friendship deepening into affection and good company.',
    'Practical talks and meetings about money.',
    'A journey or busy effort that moves work along.',
    'Beware of mixed loyalties and distance crossed with difficulty.',
  ],
  ['9',
    'The wish card: happiness and a hope coming close.',
    'A welcome surprise or gain in money matters.',
    'Documents or agreements and a push for achievement.',
    'Worry and grief: a hard stretch that needs support.',
  ],
  ['10',
    'Celebration, joy and a happy gathering.',
    'Money, property or a large gain taking shape.',
    'A new position or arrangement with wider scope.',
    'A heavy burden or restriction at the end of a cycle.',
  ],
  ['J',
    'A warm-hearted, playful approach: affection on your mind.',
    'Quick news and eager dealings about money.',
    'A willing, enterprising effort to learn and help.',
    'Sharp watchfulness: check motives and details.',
  ],
  ['Q',
    'Kind, generous care that puts people first.',
    'A sociable, resourceful way with money and pleasure.',
    'Clever, lively and capable handling of affairs.',
    'Clear-eyed independence that may come across as severe.',
  ],
  ['K',
    'Fair, good-natured steadiness in matters of the heart.',
    'Firm, experienced command of money and decisions.',
    'Skilled, dependable leadership in work.',
    'Strict authority: law, rules or an exacting adviser.',
  ],
];

const RANK_NAME = { A: 'Ace', J: 'Jack', Q: 'Queen', K: 'King' };
const SUITS = ['Hearts', 'Diamonds', 'Clubs', 'Spades'];

// `rank` stays short: card art is looked up by suit and rank.
const PLAYING_CARDS_DECK = SUITS.flatMap((suit, index) => MEANINGS.map(([rank, ...meanings]) => ({
  name: `${RANK_NAME[rank] || rank} of ${suit}`,
  suit,
  rank,
  meaning: meanings[index],
})));

// Shortened 36-card deck (a standard 52-card deck with the 2, 3, 4, and 5
// ranks removed — the "Skat"/"Piquet" pack size used in several European
// cartomancy traditions, including the Gypsy Cross spread).
const SHORT_DECK_WITHOUT = ['2', '3', '4', '5'];
const PLAYING_CARDS_36_DECK = PLAYING_CARDS_DECK.filter((c) => !SHORT_DECK_WITHOUT.includes(c.rank));

module.exports = { PLAYING_CARDS_DECK, PLAYING_CARDS_36_DECK };

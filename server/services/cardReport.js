// Report content for the readings that deal cards. Wording follows each card's
// position name, never its order in the list.
'use strict';
const { POSITION_ROLES } = require('../data/spreadText');
const { SPREADS } = require('../data/spreads');

const quoted = (card) => String(card.meaning || '').replace(/[.\s]+$/, '');
const named = (card) => `${card.name}${card.reversed ? ' (reversed)' : ''}`;

/*
 * Each layout's CENTRAL PATTERN and the simple report's closing line. `at` finds
 * the card dealt to a position. Only Holy Triangle and Hexagram have positions
 * that follow one another in time; the others must not read as a sequence.
 */
const LAYOUT_TEXT = {
  lenormand_pair: {
    central: (at, focus) => `These two cards make one phrase, not a sequence. ${named(at('Subject'))} is the subject ("${quoted(at('Subject'))}"), and ${named(at('Modifier'))} colours or changes it ("${quoted(at('Modifier'))}"). For ${focus}, put the two into one concrete sentence before weighing either alone.`,
    closing: (at) => `Read these two as one phrase: ${named(at('Subject'))} is the subject and ${named(at('Modifier'))} colours it. Make one sentence from the pair before you weigh either card alone.`,
  },
  holy_triangle: {
    central: (at, focus) => `The arc runs from ${named(at('Past'))} through ${named(at('Present'))} toward ${named(at('Future'))}. It begins with "${quoted(at('Past'))}" and leads toward "${quoted(at('Future'))}." ${named(at('Present'))} marks where you are now. The reading is therefore less about a fixed outcome than about how deliberately you handle that shift in ${focus}.`,
    closing: (at) => `Together, these cards move from ${named(at('Past'))} through ${named(at('Present'))} toward ${named(at('Future'))} — that arc is worth sitting with, and the present card is where you can act.`,
  },
  gypsy_cross: {
    central: (at, focus) => `${named(at('The Querent'))} stands for you now, and ${named(at('The Foundation'))} is what the situation rests on. The heart of the spread is the balance between ${named(at('What Helps'))}, which helps, and ${named(at('What Hinders'))}, which hinders. ${named(at('The Outcome'))} shows where things head if that balance does not change. For ${focus}, ask which side of it you can actually strengthen or reduce.`,
    closing: (at) => `Weigh ${named(at('What Helps'))} (what helps) against ${named(at('What Hinders'))} (what hinders) first; ${named(at('The Outcome'))} shows where things head only while that balance stays as it is.`,
  },
  hexagram: {
    central: (at, focus) => `The time line runs from ${named(at('Past'))} through ${named(at('Present'))} to ${named(at('Future'))}. ${named(at('Internal Influence'))} works from inside and ${named(at('External Influence'))} from outside. ${named(at('Advice'))} is the card to act on, and ${named(at('Likely Outcome'))} shows where that may lead. For ${focus}, turn the advice into one or two actions.`,
    closing: (at) => `Read the line from ${named(at('Past'))} through ${named(at('Present'))} to ${named(at('Future'))} first, then let ${named(at('Advice'))} (advice) shape what you do before you look to ${named(at('Likely Outcome'))} as the likely outcome.`,
  },
  solomon_star: {
    central: (at, focus) => `${named(at('Root Cause'))} marks where this began and ${named(at('Present State'))} how it stands now, with ${named(at('Hidden Influence'))} as a possible influence not yet in view. ${named(at('What Blocks You'))} stands in the way and ${named(at('What Supports You'))} is there to lean on. ${named(at('Near Future'))} is approaching, ${named(at('Ultimate Outcome'))} remains an open longer result, and ${named(at('Deeper Lesson'))} is the thread that joins them. For ${focus}, start with the block and the support.`,
    closing: (at) => `Set ${named(at('What Blocks You'))} (what blocks you) beside ${named(at('What Supports You'))} (what supports you), then let ${named(at('Deeper Lesson'))} tie the picture together; ${named(at('Ultimate Outcome'))} remains open.`,
  },
  seven_planets: {
    central: (at, focus, asked) => {
      const [sun, moon, mercury, venus, mars, jupiter, saturn] = SPREADS.seven_planets.positions.map((position) => named(at(position)));
      return `These cards are not a sequence: each speaks to its own area. ${sun} and ${moon} describe who you are and what you need; ${mercury}, ${venus} and ${mars}, how you think, relate and act; ${jupiter} and ${saturn}, where to grow and where to hold back. For ${focus}, begin with ${asked ? 'the area closest to your question' : 'the area that needs you most'}.`;
    },
    closing: (_, asked) => `These seven cards are not a sequence: each speaks to its own area of life. Start with ${asked ? 'the one closest to your question' : 'the one that needs you most'}.`,
  },
};

// For a single draw, and for a reading without cards.
const SINGLE_CLOSING = 'Sit with this one a moment before you act on it — a single card is a prompt, not a verdict.';
const SINGLE_TEXT = {
  central: ([{ card }], _focus, asked) => `${named(card)} frames ${asked ? 'this question' : 'this moment'} through "${quoted(card)}." One card is a focus for reflection, not proof that a particular outcome is inevitable.`,
  closing: () => SINGLE_CLOSING,
};

// For positions this file cannot place: nothing is assumed about how they relate.
const NEUTRAL_TEXT = {
  central: (cards, focus, asked) => `Read each card through its position, then consider what they say together. For ${focus}, start with ${asked ? 'the position closest to your question' : 'the position that stands out to you'}.`,
  closing: () => 'Read each card through its position before you act on any single card alone.',
};

const EMPTY_TEXT = {
  central: () => 'No card data was available, so the guidance stays focused on the situation and the decisions around it.',
  closing: () => SINGLE_CLOSING,
};

/** The wording that fits these cards: a layout's own only when all its positions are there. */
function readingText(type, cards) {
  if (!cards.length) return EMPTY_TEXT;
  if (!Object.hasOwn(SPREADS, type)) return cards.length === 1 ? SINGLE_TEXT : NEUTRAL_TEXT;
  const dealt = new Map(cards.map((entry) => [entry.position, entry.card]));
  if (!SPREADS[type].positions.every((position) => dealt.has(position))) return NEUTRAL_TEXT;
  const at = (position) => dealt.get(position);
  return {
    central: (_, focus, asked) => LAYOUT_TEXT[type].central(at, focus, asked),
    closing: (_, asked) => LAYOUT_TEXT[type].closing(at, asked),
  };
}

function cardLine(dc) {
  const orientation = dc.card.reversed ? ' (reversed)' : '';
  return `${dc.position}: ${dc.card.name}${orientation} — ${dc.card.meaning}`;
}

/** The card, what its position asks of it, and what a reversal changes. */
function cardEntry(entry) {
  const notes = [
    Object.hasOwn(POSITION_ROLES, entry.position) ? POSITION_ROLES[entry.position] : '',
    entry.card.reversed
      ? `Because ${entry.card.name} is reversed, read its theme as delayed, turned inward, or blocked, and ask what that means here.`
      : '',
  ].filter(Boolean);
  return notes.length ? `${cardLine(entry)}\n${notes.join(' ')}` : cardLine(entry);
}

const SUIT_THEMES = {
  wands: 'drive', cups: 'feeling', swords: 'thought and conflict', pentacles: 'work and resources',
  hearts: 'love', diamonds: 'money', clubs: 'work', spades: 'challenge',
};

/** What the cards say as a group: major arcana, a repeated suit, reversals. */
function themeLines(cards) {
  const lines = [];
  const majors = cards.filter(({ card }) => card.arcana === 'major').length;
  if (cards.length > 1 && majors >= 2 && majors * 3 >= cards.length) {
    lines.push(`${majors} of these ${cards.length} cards are major arcana, so larger themes weigh more here than everyday detail.`);
  }
  const suits = new Map();
  for (const { card } of cards) {
    const suit = String(card.suit || '').toLowerCase();
    if (Object.hasOwn(SUIT_THEMES, suit)) suits.set(suit, (suits.get(suit) || 0) + 1);
  }
  const [suit, count] = [...suits].sort((a, b) => b[1] - a[1])[0] || [];
  if (count >= 2 && count * 2 >= cards.length) {
    lines.push(`${count} cards are ${suit[0].toUpperCase()}${suit.slice(1)}: ${SUIT_THEMES[suit]} runs through this reading.`);
  }
  const reversed = cards.filter(({ card }) => card.reversed).length;
  if (reversed) {
    lines.push(`${reversed} card${reversed > 1 ? 's are' : ' is'} reversed. A reversal points to something delayed, internalised, or resisted rather than the opposite meaning.`);
  }
  return lines;
}

/** The free report: the cards together first, then each in its position. */
function cardSummaryLines(type, cards, { asked } = {}) {
  const text = readingText(type, cards);
  return [
    'THE BIG PICTURE',
    text.central(cards, 'this situation', asked),
    ...themeLines(cards),
    '',
    'CARD BY CARD',
    ...cards.map(cardEntry),
    '',
    text.closing(cards, asked),
  ];
}

/** The card section and central pattern of a detailed report. */
function cardAnalysis(type, cards, focusLabel, { asked } = {}) {
  const lines = cards.map(cardEntry);
  const reversed = cards.filter((entry) => entry.card.reversed);
  if (reversed.length) {
    lines.push('', `${reversed.length} card${reversed.length > 1 ? 's are' : ' is'} reversed. A reversal points to something delayed, internalised, or resisted rather than a simple reversal of meaning.`);
  }
  return {
    heading: 'CARD-BY-CARD GUIDANCE',
    lines,
    central: readingText(type, cards).central(cards, focusLabel, asked),
  };
}

module.exports = { cardAnalysis, cardSummaryLines };

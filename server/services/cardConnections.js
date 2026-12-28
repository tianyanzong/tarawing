// What the cards of a draw say about one another, following docs/skills/. Every
// rule picks cards by position name; a layout missing one gets nothing at all.
'use strict';
const { CARD_TONES } = require('../data/cardTones');
const { LENORMAND_PHRASES } = require('../data/lenormandPhrases');
const { SPREADS } = require('../data/spreads');

const SUIT_THEMES = {
  wands: 'drive', cups: 'feeling', swords: 'thought and conflict', pentacles: 'work and resources',
  hearts: 'love', diamonds: 'money', clubs: 'work', spades: 'challenge',
};

const RANK_PACE = {
  A: 'a fresh start', 2: 'a pairing or exchange', 3: 'early growth', 4: 'a pause to settle',
  5: 'movement and change', 6: 'help given or repaid', 7: 'a check before going on',
  8: 'busy progress', 9: 'something nearly reached', 10: 'completion',
  J: 'a message or an eager effort', Q: 'handling with care and skill', K: 'taking firm charge',
};
const RANK_NAME = { A: 'Ace', J: 'Jack', Q: 'Queen', K: 'King' };

const PLANET_AREAS = [
  'your sense of yourself', 'how you feel', 'a conversation', 'what you care for',
  'what you act on', 'where you can grow', 'a limit or duty',
];
/** The planet, by its place in the layout, closest to each kind of question. */
const PLANET_FOR = { relationships: 3, career: 4, money: 5, wellbeing: 1, transition: 2, decision: 2 };

const SCORE = { easy: 1, mixed: 0, hard: -1 };

const has = (table, key) => Object.hasOwn(table, key);
const trimmed = (card) => String(card.meaning || '').replace(/[.\s]+$/, '');
const named = (card) => `${card.name}${card.reversed ? ' (reversed)' : ''}`;

/** 1, 0 or -1 for a card whose tone is known, otherwise null. */
function score(card) {
  let tone = null;
  if (has(CARD_TONES.tarot, card.name)) tone = CARD_TONES.tarot[card.name][card.reversed ? 1 : 0];
  else if (has(CARD_TONES.playing_cards, card.name)) tone = CARD_TONES.playing_cards[card.name];
  else if (has(CARD_TONES.lenormand, card.name)) tone = CARD_TONES.lenormand[card.name];
  return tone ? SCORE[tone] : null;
}

const suitOf = (card) => {
  const suit = String(card.suit || '').toLowerCase();
  return has(SUIT_THEMES, suit) ? suit : null;
};
const capital = (word) => word[0].toUpperCase() + word.slice(1);

/** A Lenormand pair read as one phrase: what the matter is, then what colours it. */
function pairPhrase(subject, modifier) {
  const half = (card, i) => (has(LENORMAND_PHRASES, card.name) ? LENORMAND_PHRASES[card.name][i] : null);
  const noun = half(subject, 0);
  const colour = half(modifier, 1);
  const phrase = noun && colour ? `${noun}, ${colour}` : `${named(subject)} coloured by ${named(modifier)}`;
  return `These two cards make one phrase: ${phrase}.`;
}

/*
 * Each rule takes the cards in the layout's own position order. `key` names the
 * one or two cards the free report starts from.
 */
const RULES = {
  tarot: {
    lines: ([card]) => {
      if (card.arcana === 'major') return [`${named(card)} is major arcana: a larger theme.`];
      const suit = suitOf(card);
      return suit ? [`${capital(suit)} speaks of ${SUIT_THEMES[suit]}.`] : [];
    },
    action: ([card]) => {
      const suit = card.arcana === 'major' ? null : suitOf(card);
      return suit
        ? `Notice where ${SUIT_THEMES[suit]} comes up this week, with ${named(card)} in mind.`
        : `Notice where the theme of ${named(card)} shows up this week.`;
    },
    key: (cards) => cards,
  },
  playing_cards: {
    lines: ([card]) => {
      const suit = suitOf(card);
      if (!suit || !has(RANK_PACE, card.rank)) return [];
      return [`${capital(suit)} set the area: ${SUIT_THEMES[suit]}. The ${RANK_NAME[card.rank] || card.rank} sets the pace: ${RANK_PACE[card.rank]}.`];
    },
    action: ([card]) => {
      const suit = suitOf(card);
      return suit ? `Take one practical step about ${SUIT_THEMES[suit]} this week.` : null;
    },
    key: (cards) => cards,
  },
  lenormand_pair: {
    lines: ([subject, modifier]) => {
      const tone = score(modifier);
      const effect = tone ? ` The second card makes it ${tone > 0 ? 'easier' : 'heavier'}.` : '';
      return [`Read ${named(subject)} as the matter and ${named(modifier)} as what shapes it.${effect}`];
    },
    action: () => 'Check the phrase against one fact you can verify.',
    key: (cards) => cards,
  },
  holy_triangle: {
    lines: ([past, , future]) => {
      const from = score(past);
      const to = score(future);
      if (from === null || to === null) return [];
      let change = 'the theme shifts rather than turns';
      if (from > 0 && to < 0) change = 'the going gets harder';
      if (from < 0 && to > 0) change = 'things ease';
      return [`From ${named(past)} to ${named(future)}: ${change}.`];
    },
    action: ([, present]) => `Act on ${named(present)}: it is the card you can still work with.`,
    key: ([, present, future]) => [present, future],
  },
  gypsy_cross: {
    lines: ([querent, helps, hinders, foundation, outcome]) => {
      const help = score(helps);
      const hindrance = score(hinders);
      let weight = '';
      if (help !== null && hindrance !== null) {
        // A hard card is a weak help and a strong obstacle.
        const balance = help + hindrance;
        if (balance > 0) weight = ': the help reads stronger than the obstacle';
        else if (balance < 0) weight = ': the obstacle reads heavier than the help for now';
        else weight = ': neither clearly outweighs the other';
      }
      return [
        `${named(querent)} rests on ${named(foundation)}.`,
        `${named(helps)} against ${named(hinders)}${weight}.`,
        `${named(outcome)} holds only while that balance does.`,
      ];
    },
    action: ([, helps, hinders]) => `Use ${named(helps)} before you fight ${named(hinders)}.`,
    key: ([, , hinders, , outcome]) => [hinders, outcome],
  },
  hexagram: {
    lines: ([, , future, inner, outer, , outcome]) => {
      const lines = [`Inside, ${named(inner)}; outside, ${named(outer)}. The inside one is yours to work on.`];
      // Only an easy card against a hard one counts as pulling apart.
      if (score(future) && score(outcome) && score(future) !== score(outcome)) {
        lines.push(`${named(future)} and ${named(outcome)} pull apart: following the advice may change the course.`);
      }
      return lines;
    },
    action: ([, , , inner, , advice]) => `Turn ${named(advice)} into one step with ${named(inner)} in mind.`,
    key: ([, , , , , advice, outcome]) => [advice, outcome],
  },
  solomon_star: {
    lines: ([root, now, hidden, blocks, supports, near, lesson, ultimate]) => [
      `Root to now: ${named(root)}, then ${named(now)}.`,
      `${named(hidden)} may explain the first pair; check it before relying on it.`,
      `Block and support: ${named(blocks)} against ${named(supports)}.`,
      `Near and far: ${named(near)} is approaching, ${named(ultimate)} is later and still open.`,
      `${named(lesson)} ties the three together.`,
    ],
    action: ([, , , blocks, supports]) => `Lean on ${named(supports)} to loosen ${named(blocks)}.`,
    key: ([, , , blocks, supports]) => [blocks, supports],
  },
  seven_planets: {
    lines: (cards, { focus }) => {
      const [sun, moon, mercury, venus, mars, jupiter, saturn] = cards.map(named);
      return [
        `Who you are and what you need: ${sun} and ${moon}.`,
        `How you think, relate and act: ${mercury}, ${venus} and ${mars}.`,
        `Where to grow and where to hold back: ${jupiter} and ${saturn}.`,
        `Begin with ${named(cards[PLANET_FOR[focus] || 0])}.`,
      ];
    },
    action: (_, { focus }) => `Give one step this week to ${PLANET_AREAS[PLANET_FOR[focus] || 0]}.`,
    key: (cards, { focus }) => [cards[PLANET_FOR[focus] || 0]],
  },
};

/** The layout's rule and its cards in position order, or null when any is missing. */
function ruleFor(type, cards) {
  if (!has(RULES, type)) return null;
  if (!has(SPREADS, type)) return cards.length === 1 ? { rule: RULES[type], ordered: [cards[0].card] } : null;
  const dealt = new Map(cards.map((entry) => [entry.position, entry.card]));
  if (!SPREADS[type].positions.every((position) => dealt.has(position))) return null;
  return { rule: RULES[type], ordered: SPREADS[type].positions.map((position) => dealt.get(position)) };
}

function connectionLines(type, cards, options = {}) {
  const found = ruleFor(type, cards);
  return found ? found.rule.lines(found.ordered, options) : [];
}

function cardAction(type, cards, options = {}) {
  const found = ruleFor(type, cards);
  return found ? found.rule.action(found.ordered, options) : null;
}

/** The one or two dealt cards, with their positions, that a reading starts from. */
function keyCards(type, cards, options = {}) {
  const found = ruleFor(type, cards);
  if (!found) return [];
  const keys = found.rule.key(found.ordered, options);
  return cards.filter(({ card }) => keys.includes(card));
}

/** Where the free report says to begin. */
function keyLine(type, cards, options = {}) {
  const found = ruleFor(type, cards);
  if (!found) return null;
  const parts = found.rule.key(found.ordered, options)
    .map((card) => [named(card), options.namesOnly ? '' : trimmed(card)].filter(Boolean).join(' — '));
  const lead = options.asked && !options.namesOnly ? 'For your question, start with' : 'Start with';
  return `${lead} ${parts.join(', and ')}.`;
}

module.exports = {
  SUIT_THEMES, cardAction, connectionLines, keyCards, keyLine, named, pairPhrase, score, suitOf,
};

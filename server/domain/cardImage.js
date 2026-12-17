// Which picture under assets/cards/ shows a card. The names match the client's
// art files (client/features/draw/art/resolver.ts).
'use strict';

const LENORMAND = [
  'rider', 'clover', 'ship', 'house', 'tree', 'clouds', 'snake', 'coffin', 'bouquet',
  'scythe', 'whip', 'birds', 'child', 'fox', 'bear', 'stars', 'stork', 'dog',
  'tower', 'garden', 'mountain', 'path', 'mice', 'heart', 'ring', 'book', 'letter',
  'man', 'woman', 'lilies', 'sun', 'moon', 'key', 'fish', 'anchor', 'cross',
];
const MAJORS = [
  'TheFool', 'TheMagician', 'TheHighPriestess', 'TheEmpress', 'TheEmperor', 'TheHierophant',
  'TheLovers', 'TheChariot', 'Strength', 'TheHermit', 'WheelOfFortune', 'Justice',
  'TheHangedMan', 'Death', 'Temperance', 'TheDevil', 'TheTower', 'TheStar', 'TheMoon',
  'TheSun', 'Judgement', 'TheWorld',
];
const TAROT_RANKS = ['Ace', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Page', 'Knight', 'Queen', 'King'];
const TAROT_SUITS = { cups: 'Cups', pentacles: 'Pentacles', swords: 'Swords', wands: 'Wands' };
const PLAYING_SUITS = new Set(['hearts', 'diamonds', 'clubs', 'spades']);
const PLAYING_RANKS = { A: 'ace', J: 'jack', Q: 'queen', K: 'king' };
const two = (number) => String(number).padStart(2, '0');

/** `deck/file` without the extension, or null for a card with no picture. */
function cardImageKey(card) {
  if (card.n != null && LENORMAND[card.n - 1]) return `lenormand/${two(card.n)}_${LENORMAND[card.n - 1]}`;
  if (card.arcana === 'major') {
    return MAJORS[card.num] ? `tarot/${two(card.num)}-${MAJORS[card.num]}` : null;
  }
  const joker = /^(?:(red|black) joker|joker (red|black))$/i.exec(String(card.name || '').trim());
  if (joker) return `playing/joker_${(joker[1] || joker[2]).toLowerCase()}`;
  const suit = String(card.suit || '').toLowerCase();
  if (card.arcana === 'minor') {
    const rank = TAROT_RANKS.indexOf(card.rank) + 1;
    return rank && TAROT_SUITS[suit] ? `tarot/${TAROT_SUITS[suit]}${two(rank)}` : null;
  }
  if (!card.rank || !PLAYING_SUITS.has(suit)) return null;
  const rank = String(card.rank).toUpperCase();
  return `playing/${PLAYING_RANKS[rank] || rank}_of_${suit}`;
}

module.exports = { cardImageKey };

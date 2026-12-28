// Deals a draw again in the browser, from the seed the server showed, and compares.
// Written apart from the server's code (server/domain/shuffle) on purpose: it repeats
// the way of dealing that `version` 1 names. tests/client/drawProof.test.ts compares them.
import type { DrawnCard, DrawProof } from '../../../lib/types';

const WORD_RANGE = 2 ** 32;
const numbers = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => from + index);

const SHORT_RANKS = ['a', ...numbers(6, 10), 'j', 'q', 'k'];
const ALL_RANKS = ['a', ...numbers(2, 10), 'j', 'q', 'k'];
const playing = (ranks: Array<string | number>) => ['hearts', 'diamonds', 'clubs', 'spades']
  .flatMap((suit) => ranks.map((rank) => `playing_${suit}_${rank}`));

/** The cards of each pack in the order they lie before the shuffle. */
const PACKS: Record<string, string[]> = {
  tarot: [
    ...numbers(0, 21).map((number) => `tarot_major_${number}`),
    ...['wands', 'cups', 'swords', 'pentacles'].flatMap(
      (suit, index) => numbers(0, 13).map((rank) => `tarot_minor_${suit}_${index * 14 + rank}`),
    ),
  ],
  lenormand: numbers(1, 36).map((number) => `lenormand_${number}`),
  playing_cards: playing(ALL_RANKS),
  playing_cards_36: playing(SHORT_RANKS),
};

const fromHex = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16));
const toHex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');

/** Whole numbers below a limit, from HMAC-SHA256(seed, block number), without favouring any. */
async function numberStream(seed: Uint8Array<ArrayBuffer>, subtle: SubtleCrypto) {
  const key = await subtle.importKey('raw', seed, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  let block = new DataView(new ArrayBuffer(0));
  let offset = 0;
  let counter = 0;
  async function nextWord() {
    if (offset === block.byteLength) {
      const input = new DataView(new ArrayBuffer(8));
      input.setUint32(4, counter);
      counter += 1;
      block = new DataView(await subtle.sign('HMAC', key, input));
      offset = 0;
    }
    offset += 4;
    return block.getUint32(offset - 4);
  }
  return async function below(limit: number) {
    const usable = WORD_RANGE - (WORD_RANGE % limit);
    let word = await nextWord();
    while (word >= usable) word = await nextWord();
    return word % limit;
  };
}

async function dealAgain(deck: string, count: number, proof: DrawProof, subtle: SubtleCrypto) {
  if (proof.version !== 1 || !Object.hasOwn(PACKS, deck)) throw new Error('This way of dealing is not known here.');
  const below = await numberStream(fromHex(proof.seed), subtle);
  const pack = [...PACKS[deck]];
  for (let last = pack.length - 1; last > 0; last -= 1) {
    const other = await below(last + 1);
    [pack[last], pack[other]] = [pack[other], pack[last]];
  }
  if (proof.cut) pack.push(...pack.splice(0, 1 + await below(pack.length - 1)));
  const dealt: Array<{ cardId: string; isReversed: boolean }> = [];
  for (const cardId of pack.slice(0, count)) {
    const turned = await below(WORD_RANGE) < Math.round(proof.reversedProbability * WORD_RANGE);
    // Only tarot is read upside down.
    dealt.push({ cardId, isReversed: deck === 'tarot' && turned });
  }
  return dealt;
}

/** True when the seed fits its hash and gives exactly these cards, in this order and this way up. */
export async function checkDraw(
  { deck, cards }: { deck: string; cards: DrawnCard[] }, proof: DrawProof,
  subtle: SubtleCrypto = globalThis.crypto.subtle,
): Promise<boolean> {
  const dealt = await dealAgain(deck, cards.length, proof, subtle);
  if (toHex(await subtle.digest('SHA-256', fromHex(proof.seed))) !== proof.seedHash) return false;
  return cards.every((card, index) => card.cardId === dealt[index].cardId && card.isReversed === dealt[index].isReversed);
}

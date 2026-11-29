import type { StaticImageData } from 'next/image';
import { createDeckCache, deckForType } from './deckCache';

type Manifest = Record<string, StaticImageData>;

// Each import() becomes its own script, downloaded when that deck is first needed.
export const deckArt = createDeckCache<Manifest>({
  tarot: () => import('./decks/tarot').then((module) => module.default),
  playing: () => import('./decks/playing').then((module) => module.default),
  lenormand: () => import('./decks/lenormand').then((module) => module.default),
});

/** Starts fetching a reading's art while the server deals it. */
export function preloadDeckArt(readingType: string) {
  const deck = deckForType(readingType);
  // A failure is handled when the card is shown, which tries again.
  if (deck) deckArt.load(deck).catch(() => {});
}

// Which deck a reading uses, and a load-once cache for deck manifests.
import { readingType } from '../../../lib/readingTypes';
import type { CardArtDescriptor } from './resolver';

export type Deck = CardArtDescriptor['deck'];

export function deckForType(type: string): Deck | null {
  return readingType(type)?.deck ?? null;
}

/** Loads each deck once. A failed load is forgotten, so it can be tried again. */
export function createDeckCache<T>(loaders: Partial<Record<Deck, () => Promise<T>>>) {
  const loaded = new Map<Deck, T>();
  const pending = new Map<Deck, Promise<T>>();

  return {
    peek: (deck: Deck) => loaded.get(deck),
    load(deck: Deck): Promise<T> {
      let request = pending.get(deck);
      if (!request) {
        const loader = loaders[deck];
        if (!loader) return Promise.reject(new Error(`No loader for the ${deck} deck`));
        request = loader().then(
          (value) => {
            loaded.set(deck, value);
            return value;
          },
          (error) => {
            pending.delete(deck);
            throw error;
          },
        );
        pending.set(deck, request);
      }
      return request;
    },
  };
}

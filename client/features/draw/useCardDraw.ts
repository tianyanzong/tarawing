'use client';

import { useReadingRequest } from '@/features/readings/useReadingRequest';
import type { ReadingType } from '@/lib/types';
import { useDrawEntropy } from './useDrawEntropy';

/** The surfaces on which cards are dealt. */
export type CardSurface = 'tarot' | 'spreads' | 'planets';

/** Drawing cards on one surface: the shuffling gesture, the request and its result. */
export function useCardDraw(surface: CardSurface, fallback = 'The layout could not be dealt. Please try again.') {
  const { loading, error, reading, request, clear } = useReadingRequest(surface);
  const { ritual, collectEntropy } = useDrawEntropy();

  const draw = (type: ReadingType, question: string) => request(
    async () => ({ type, question: question || undefined, entropy: await collectEntropy() }),
    fallback,
  );

  return { loading, error, reading, clear, ritual, draw };
}

export type CardDraw = ReturnType<typeof useCardDraw>;

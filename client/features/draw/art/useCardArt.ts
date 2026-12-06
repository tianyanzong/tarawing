'use client';

import { useEffect, useState } from 'react';
import type { StaticImageData } from 'next/image';
import type { Card } from '@/lib/types';
import { deckArt } from './load';
import { resolveCardArtDescriptor } from './resolver';

export type CardArt =
  | { status: 'missing' | 'loading' | 'failed'; asset: null }
  | { status: 'ready'; asset: StaticImageData };

/** The artwork for one card, fetching its deck's manifest when necessary. */
export function useCardArt(card: Card): CardArt {
  const descriptor = resolveCardArtDescriptor(card);
  const deck = descriptor?.deck;
  const [failed, setFailed] = useState(false);
  const [, setArrivals] = useState(0);

  useEffect(() => {
    if (!deck) return undefined;
    let active = true;
    // The manifest may have arrived between the render and this effect.
    if (deckArt.peek(deck)) {
      queueMicrotask(() => { if (active) setArrivals((count) => count + 1); });
      return () => { active = false; };
    }
    deckArt.load(deck).then(
      () => { if (active) setArrivals((count) => count + 1); },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [deck]);

  if (!descriptor) return { status: 'missing', asset: null };
  const manifest = deckArt.peek(descriptor.deck);
  if (!manifest) return { status: failed ? 'failed' : 'loading', asset: null };
  const asset = manifest[descriptor.key];
  return asset ? { status: 'ready', asset } : { status: 'missing', asset: null };
}

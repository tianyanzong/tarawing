'use client';
import { useState } from 'react';
import type { DrawnCard } from '@/lib/types';
import { deckForType } from '@/features/draw/art/deckCache';
import { deckArt } from '@/features/draw/art/load';
import { resolveCardArtDescriptor } from '@/features/draw/art/resolver';
import { typeLabel } from '@/lib/labels';
import { drawShareImage } from './shareImage';

/** Phones get the system's share sheet; elsewhere the file is downloaded. */
async function handOver(file: File) {
  if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      // Closing the sheet is a choice; any other refusal falls back to a download.
      if (e instanceof Error && e.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function useShareImage(type: string, cards: DrawnCard[]) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    setBusy(true); setError(null);
    try {
      const deck = deckForType(type);
      if (!deck) throw new Error('No card art for this reading.');
      const manifest = await deckArt.load(deck);
      const pictures = cards.map(({ position, card }) => {
        const asset = manifest[resolveCardArtDescriptor(card)?.key ?? ''];
        if (!asset) throw new Error(`No art for ${card.name}`);
        return { position, name: card.name, reversed: !!card.reversed, src: asset.src };
      });
      const blob = await drawShareImage(typeLabel(type), pictures);
      await handOver(new File([blob], `tarawing-${type.replaceAll('_', '-')}.png`, { type: 'image/png' }));
    } catch {
      setError('Could not make the picture. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return { create, busy, error };
}

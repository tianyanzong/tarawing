'use client';
import type { DrawnCard } from '@/lib/types';
import { useShareImage } from './useShareImage';

export default function ShareImageButton({ type, cards }: { type: string; cards: DrawnCard[] }) {
  const { create, busy, error } = useShareImage(type, cards);

  return (
    <div className="share-image">
      <button type="button" className="btn btn-ghost" onClick={create} disabled={busy}>Create share image</button>
      <p className="form-note">A picture of the cards only. Your question and report are not in it.</p>
      {error && <p className="form-error">{error}</p>}
    </div>
  );
}

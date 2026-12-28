'use client';

import { useState } from 'react';
import type { DrawnCard, DrawProof } from '@/lib/types';
import { checkDraw } from '../proof/replay';

const ANSWERS = {
  same: 'Dealt again from this seed in your browser: the same cards, in the same order and the same way up.',
  different: 'Dealt again from this seed, the cards came out differently. Please tell us about this reading.',
  failed: 'Your browser could not check this draw.',
};

/** The seed of a draw, for its owner, and a button that deals it again in the browser. */
export default function DrawProofPanel({ deck, cards, proof }: { deck?: string; cards: DrawnCard[]; proof?: DrawProof | null }) {
  const [answer, setAnswer] = useState<keyof typeof ANSWERS | null>(null);
  if (!proof || !deck) return null;

  const check = () => checkDraw({ deck, cards }, proof)
    .then((same) => setAnswer(same ? 'same' : 'different'), () => setAnswer('failed'));

  return (
    <details className="draw-proof mb-20">
      <summary>How these cards were drawn</summary>
      <p className="form-note">
        This random seed was made for this draw alone. It decided the order of the deck and, in tarot, which cards are
        reversed, so the same seed always deals the same cards. Checking shows that the cards fit the seed; it cannot show
        how the seed itself was made. A share link does not carry it.
      </p>
      <dl>
        <dt>Seed</dt>
        <dd><code>{proof.seed}</code></dd>
        <dt>SHA-256 of the seed</dt>
        <dd><code>{proof.seedHash}</code></dd>
      </dl>
      <button type="button" className="btn btn-ghost btn-compact" onClick={check}>Check this draw</button>
      <p className="form-note" role="status">{answer && ANSWERS[answer]}</p>
    </details>
  );
}

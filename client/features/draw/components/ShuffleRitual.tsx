'use client';

import type { PointerEvent } from 'react';

interface ShuffleRitualProps {
  supported: boolean;
  /** 0 to 1. */
  progress: number;
  onSample: (x: number, y: number, t: number) => void;
}

export default function ShuffleRitual({ supported, progress, onSample }: ShuffleRitualProps) {
  if (!supported) return null;
  const percent = Math.round(progress * 100);
  const ready = percent >= 100;

  function sample(event: PointerEvent<HTMLDivElement>) {
    onSample(event.clientX, event.clientY, event.timeStamp);
  }

  return (
    <div className="shuffle-ritual">
      <p className="shuffle-ritual__title">Add your own gesture (optional)</p>
      <div
        className={`shuffle-ritual__veil${ready ? ' is-ready' : ''}`}
        role="group"
        aria-label="Shuffle gesture area"
        onPointerDown={sample}
        onPointerMove={sample}
      >
        <span aria-live="polite">
          {ready ? 'Your gesture is ready.' : 'Move your pointer or drag a finger here.'}
        </span>
      </div>
      <div
        className="shuffle-ritual__meter"
        role="progressbar"
        aria-label="Gesture collected"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <span style={{ width: `${percent}%` }} />
      </div>
      <p className="form-note">
        Your gesture is mixed into the server&apos;s secure shuffle. Drawing works without it.
      </p>
    </div>
  );
}

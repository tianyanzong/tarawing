'use client';
import { useState } from 'react';
import Link from 'next/link';
import type { DailyTopic } from '@/lib/types';
import { useDailyCard } from './useDailyCard';

export default function DailyCardPanel({ onDrawn }: { onDrawn: () => void }) {
  const { card, loaded, busy, error, draw } = useDailyCard(onDrawn);
  const [topic, setTopic] = useState<DailyTopic | ''>('');

  return (
    <div className="panel daily-card">
      <h3 style={{ fontSize: 17, marginBottom: 12 }}>Card of the day</h3>
      {card ? (
        <>
          <p><strong>{card.card.name}{card.card.reversed ? ' (reversed)' : ''}</strong></p>
          <p>{card.message}</p>
          <Link href={`/readings/${card.id}`} className="btn btn-ghost btn-compact">Open this reading</Link>
        </>
      ) : loaded && (
        <>
          <p className="form-note">One card a day. It stays the same until tomorrow.</p>
          <div className="form-field">
            <label htmlFor="daily-topic">About</label>
            <select id="daily-topic" value={topic} onChange={(e) => setTopic(e.target.value as DailyTopic | '')}>
              <option value="">Anything</option>
              <option value="relationships">Relationships</option>
              <option value="career">Work</option>
              <option value="money">Money</option>
            </select>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => draw(topic)} disabled={busy}>Draw today’s card</button>
        </>
      )}
      {error && <p className="form-error">{error}</p>}
    </div>
  );
}

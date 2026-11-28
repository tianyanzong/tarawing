'use client';

import Link from 'next/link';
import { useSession } from '@/state/sessionStore';
import type { Surface } from '@/state/reducer';

const SHOWN = 10;

/** Readings made in this tab, other than the one on screen. */
export default function TabHistory({ current }: { current: Surface }) {
  const { state } = useSession();
  const onScreen = state.results[current]?.id;
  const earlier = state.history.filter((entry) => entry.id !== onScreen).slice(0, SHOWN);
  if (!earlier.length) return null;

  return (
    <section className="tab-history" aria-labelledby="tab-history-title">
      <h2 id="tab-history-title">Earlier in this tab</h2>
      <p className="form-note">Kept until you close the tab or sign out.</p>
      <ul>
        {earlier.map((entry) => (
          <li key={entry.id}>
            <span className="tab-history__what">
              <strong>{entry.type.replace(/_/g, ' ')}</strong>
              {entry.question && <span> — {entry.question}</span>}
            </span>
            <time dateTime={entry.createdAt}>
              {new Date(entry.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </time>
            <Link href={`/readings/${entry.id}`} className="btn btn-ghost btn-compact">Open</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

'use client';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import type { SpreadResult } from '@/lib/types';
import ReportFlow from '@/components/ReportFlow';
import CardDisplay from '@/components/CardDisplay';
import NatalMode from '@/features/astrology/NatalMode';
import SynastryMode from '@/features/astrology/SynastryMode';
import TransitMode from '@/features/astrology/TransitMode';
import ShuffleRitual from '@/features/draw/components/ShuffleRitual';
import { useDrawEntropy } from '@/features/draw/useDrawEntropy';

const MODES = [
  { key: 'natal', label: 'Natal Chart', View: NatalMode },
  { key: 'transit', label: 'Transits', View: TransitMode },
  { key: 'synastry', label: 'Synastry', View: SynastryMode },
  { key: 'seven_planets', label: 'Seven Planets', View: SevenPlanetsMode },
] as const;

function SevenPlanetsMode() {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ id: string; spread: SpreadResult } | null>(null);

  const { ritual, collectEntropy } = useDrawEntropy();

  async function draw() {
    setLoading(true); setError(null); setResult(null);
    try {
      const res = await api.post<{ id: string; resultBasic: SpreadResult }>('/api/readings', {
        type: 'seven_planets', question: question || undefined, entropy: await collectEntropy(),
      });
      setResult({ id: res.id, spread: res.resultBasic });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'The layout could not be dealt. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <p className="form-note" style={{ marginBottom: 30 }}>
        The bridge between cards and astrology: one Tarot card drawn for each
        of the seven classical planetary domains — Sun, Moon, Mercury, Venus,
        Mars, Jupiter, and Saturn. (7 Tarot cards.)
      </p>
      <div className="form-field">
        <label htmlFor="planets-question">Your question (optional)</label>
        <textarea id="planets-question" rows={3} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="What should I focus on this year?" />
      </div>
      <ShuffleRitual {...ritual} />
      <button className="btn btn-primary" onClick={draw} disabled={loading}>
        {loading ? 'Dealing…' : 'Deal the Seven Planets'}
      </button>
      {error && <p className="form-error" style={{ marginTop: 14 }}>{error}</p>}
      {result && (
        <>
          <CardDisplay cards={result.spread.cards} />
          <ReportFlow readingId={result.id} />
        </>
      )}
    </>
  );
}

function AstrologyPageContent() {
  const params = useSearchParams();
  const requested = MODES.find((entry) => entry.key === params.get('mode'));
  const [mode, setMode] = useState<(typeof MODES)[number]['key']>(requested?.key ?? 'natal');
  const { View } = MODES.find((entry) => entry.key === mode)!;

  return (
    <div className="container container--narrow" style={{ paddingTop: 50, paddingBottom: 70 }}>
      <h1 className="heading-tarot" style={{ fontSize: 34, marginBottom: 20 }}>Astrology</h1>

      <div className="mode-tabs">
        {MODES.map((entry) => (
          <button key={entry.key} className={`tab-btn ${mode === entry.key ? 'is-active' : ''}`} onClick={() => setMode(entry.key)}>
            {entry.label}
          </button>
        ))}
      </div>

      <View />
    </div>
  );
}

export default function AstrologyPage() {
  return (
    <Suspense fallback={<div className="container" style={{ paddingTop: 50 }}><p className="form-note">Loading astrology...</p></div>}>
      <AstrologyPageContent />
    </Suspense>
  );
}

'use client';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import ReportFlow from '@/features/report/ReportFlow';
import CardDisplay from '@/features/draw/components/CardDisplay';
import NatalMode from '@/features/astrology/NatalMode';
import SynastryMode from '@/features/astrology/SynastryMode';
import TransitMode from '@/features/astrology/TransitMode';
import YearMode from '@/features/astrology/YearMode';
import ShuffleRitual from '@/features/draw/components/ShuffleRitual';
import { useDrawEntropy } from '@/features/draw/useDrawEntropy';
import SessionForm from '@/features/readings/SessionForm';
import TabHistory from '@/features/readings/TabHistory';
import { useReadingRequest } from '@/features/readings/useReadingRequest';
import { useDraft } from '@/state/sessionStore';

const MODES = [
  { key: 'natal', label: 'Natal Chart', surface: 'natal', View: NatalMode },
  { key: 'transit', label: 'Transits', surface: 'transit', View: TransitMode },
  { key: 'synastry', label: 'Synastry', surface: 'synastry', View: SynastryMode },
  { key: 'yearly', label: 'Year Ahead', surface: 'yearly', View: YearMode },
  { key: 'seven_planets', label: 'Seven Planets', surface: 'planets', View: SevenPlanetsMode },
] as const;
const modeFor = (key: string | null) => MODES.find((mode) => mode.key === key);

function SevenPlanetsMode() {
  const [{ question }, setDraft] = useDraft('planets');
  const { loading, error, reading, request } = useReadingRequest('planets');

  const { ritual, collectEntropy } = useDrawEntropy();

  function draw() {
    request(
      async () => ({ type: 'seven_planets', question: question || undefined, entropy: await collectEntropy() }),
      'The layout could not be dealt. Please try again.',
    );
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
        <textarea id="planets-question" rows={3} value={question} onChange={(e) => setDraft({ question: e.target.value })} placeholder="What should I focus on this year?" />
      </div>
      <ShuffleRitual {...ritual} />
      <button className="btn btn-primary" onClick={draw} disabled={loading}>
        {loading ? 'Dealing…' : 'Deal the Seven Planets'}
      </button>
      {error && <p className="form-error" style={{ marginTop: 14 }}>{error}</p>}
      {reading && (
        <>
          <CardDisplay cards={reading.resultBasic.cards} />
          <ReportFlow key={reading.id} readingId={reading.id} />
        </>
      )}
    </>
  );
}

function AstrologyPageContent() {
  const params = useSearchParams();
  const [draft, setDraft] = useDraft('astrology');
  const current = modeFor(params.get('mode')) ?? modeFor(draft.mode) ?? MODES[0];
  const { View } = current;

  function choose(key: string) {
    setDraft({ mode: key });
    window.history.replaceState(null, '', `?mode=${key}`);
  }

  return (
    <div className="container container--narrow" style={{ paddingTop: 50, paddingBottom: 70 }}>
      <h1 className="heading-tarot" style={{ fontSize: 34, marginBottom: 20 }}>Astrology</h1>

      <SessionForm>
        <div className="mode-tabs">
          {MODES.map((entry) => (
            <button key={entry.key} className={`tab-btn ${current.key === entry.key ? 'is-active' : ''}`} onClick={() => choose(entry.key)}>
              {entry.label}
            </button>
          ))}
        </div>

        <View />
      </SessionForm>
      <TabHistory current={current.surface} />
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

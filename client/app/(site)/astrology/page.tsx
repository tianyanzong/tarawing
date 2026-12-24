'use client';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import NatalMode from '@/features/astrology/NatalMode';
import SevenPlanetsMode from '@/features/astrology/SevenPlanetsMode';
import SynastryMode from '@/features/astrology/SynastryMode';
import TransitMode from '@/features/astrology/TransitMode';
import YearMode from '@/features/astrology/YearMode';
import SessionForm from '@/features/readings/SessionForm';
import TabHistory from '@/features/readings/TabHistory';
import { useDraft } from '@/state/sessionStore';

const MODES = [
  { key: 'natal', label: 'Natal Chart', surface: 'natal', View: NatalMode },
  { key: 'transit', label: 'Transits', surface: 'transit', View: TransitMode },
  { key: 'synastry', label: 'Synastry', surface: 'synastry', View: SynastryMode },
  { key: 'yearly', label: 'Year Ahead', surface: 'yearly', View: YearMode },
  { key: 'seven_planets', label: 'Seven Planets', surface: 'planets', View: SevenPlanetsMode },
] as const;
const modeFor = (key: string | null) => MODES.find((mode) => mode.key === key);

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

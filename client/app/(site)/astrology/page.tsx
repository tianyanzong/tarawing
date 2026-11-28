'use client';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import type { NatalChartResult, SpreadResult } from '@/lib/types';
import ReportFlow from '@/components/ReportFlow';
import ChartResult from '@/features/astrology/ChartResult';
import CardDisplay from '@/components/CardDisplay';
import ShuffleRitual from '@/features/draw/components/ShuffleRitual';
import { useDrawEntropy } from '@/features/draw/useDrawEntropy';

function NatalChartMode() {
  const [birthDate, setBirthDate] = useState('');
  const [birthTime, setBirthTime] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [timeZone, setTimeZone] = useState('');
  const [tzOffset, setTzOffset] = useState('');
  const [zones, setZones] = useState<string[]>([]);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ id: string; chart: NatalChartResult } | null>(null);

  // Filled after mount: the list comes from the visitor's browser.
  useEffect(() => {
    setZones(Intl.supportedValuesOf('timeZone'));
  }, []);

  async function cast() {
    if (!birthDate) { setError('Birth date is required.'); return; }
    setLoading(true); setError(null); setResult(null);
    try {
      const res = await api.post<{ id: string; resultBasic: NatalChartResult }>('/api/readings', {
        type: 'astrology_natal',
        birthDate,
        birthTime: birthTime || undefined,
        latitude: latitude ? Number(latitude) : undefined,
        longitude: longitude ? Number(longitude) : undefined,
        timeZone: timeZone.trim() || undefined,
        timezoneOffsetMinutes: tzOffset ? Number(tzOffset) : undefined,
        question: question || undefined,
      });
      setResult({ id: res.id, chart: res.resultBasic });
    } catch (e) {
      // Validation errors say which field is wrong; prefer that to the summary.
      const detail = e instanceof ApiError && Array.isArray(e.details)
        ? (e.details[0] as { message?: string } | undefined)?.message : undefined;
      setError(detail ?? (e instanceof ApiError ? e.message : 'Could not cast the chart. Please try again.'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <p className="form-note" style={{ marginBottom: 30 }}>
        Planet positions need your birth date. The Ascendant, Midheaven and houses
        also need your exact birth time and birth location.
      </p>

      <div className="form-field">
        <label htmlFor="birth-date">Birth date</label>
        <input id="birth-date" type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} />
      </div>
      <div className="form-field">
        <label htmlFor="birth-time">Birth time (optional, improves accuracy)</label>
        <input id="birth-time" type="time" value={birthTime} onChange={(e) => setBirthTime(e.target.value)} />
      </div>
      <div className="form-row">
        <div className="form-field">
          <label htmlFor="birth-latitude">Latitude (optional — needed for houses)</label>
          <input id="birth-latitude" type="number" step="0.0001" placeholder="e.g. 40.7128" value={latitude} onChange={(e) => setLatitude(e.target.value)} />
        </div>
        <div className="form-field">
          <label htmlFor="birth-longitude">Longitude</label>
          <input id="birth-longitude" type="number" step="0.0001" placeholder="e.g. -74.0060" value={longitude} onChange={(e) => setLongitude(e.target.value)} />
        </div>
      </div>
      <div className="form-row">
        <div className="form-field">
          <label htmlFor="birth-zone">Time zone (optional — detected from the birthplace)</label>
          <input id="birth-zone" list="time-zones" placeholder="e.g. Asia/Shanghai" value={timeZone} onChange={(e) => setTimeZone(e.target.value)} />
          <datalist id="time-zones">
            {zones.map((zone) => <option key={zone} value={zone} />)}
          </datalist>
          <span className="form-note">Daylight saving for the birth date is applied automatically.</span>
        </div>
        <div className="form-field">
          <label htmlFor="birth-offset">UTC offset in minutes (optional manual override)</label>
          <input id="birth-offset" type="number" placeholder="e.g. 480 or -300" value={tzOffset} onChange={(e) => setTzOffset(e.target.value)} />
        </div>
      </div>
      <div className="form-field">
        <label htmlFor="birth-question">Your question (optional)</label>
        <textarea id="birth-question" rows={3} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="What should I focus on this year?" />
      </div>

      <button className="btn btn-primary" onClick={cast} disabled={loading}>
        {loading ? 'Casting…' : 'Cast my chart'}
      </button>
      {error && <p className="form-error" style={{ marginTop: 14 }}>{error}</p>}

      {result && (
        <div style={{ marginTop: 30 }}>
          <ChartResult chart={result.chart} />
          <ReportFlow readingId={result.id} />
        </div>
      )}
    </>
  );
}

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
  const initialMode = params.get('mode') === 'seven_planets' ? 'seven_planets' : 'natal';
  const [mode, setMode] = useState<'natal' | 'seven_planets'>(initialMode);

  return (
    <div className="container container--narrow" style={{ paddingTop: 50, paddingBottom: 70 }}>
      <h1 className="heading-tarot" style={{ fontSize: 34, marginBottom: 20 }}>Astrology</h1>

      <div style={{ display: 'flex', gap: 10, marginBottom: 28 }}>
        <button className={`tab-btn ${mode === 'natal' ? 'is-active' : ''}`} onClick={() => setMode('natal')}>Natal Chart</button>
        <button className={`tab-btn ${mode === 'seven_planets' ? 'is-active' : ''}`} onClick={() => setMode('seven_planets')}>Seven Planets</button>
      </div>

      {mode === 'natal' ? <NatalChartMode /> : <SevenPlanetsMode />}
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

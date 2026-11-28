'use client';

import { useState } from 'react';
import ReportFlow from '@/components/ReportFlow';
import type { NatalChartResult } from '@/lib/types';
import BirthFields from './BirthFields';
import ChartResult from './ChartResult';
import { EMPTY_BIRTH, birthPayload } from './birth';
import { useReadingRequest } from './useReadingRequest';

export default function NatalMode() {
  const [birth, setBirth] = useState(EMPTY_BIRTH);
  const [question, setQuestion] = useState('');
  const { loading, error, reading, request, setError } = useReadingRequest<NatalChartResult>();

  function cast() {
    if (!birth.birthDate) { setError('Birth date is required.'); return; }
    request({ type: 'astrology_natal', ...birthPayload(birth), question: question || undefined });
  }

  return (
    <>
      <p className="form-note" style={{ marginBottom: 30 }}>
        Planet positions need your birth date. The Ascendant, Midheaven and houses
        also need your exact birth time and birth location.
      </p>
      <BirthFields idPrefix="natal" value={birth} onChange={setBirth} />
      <div className="form-field">
        <label htmlFor="natal-question">Your question (optional)</label>
        <textarea id="natal-question" rows={3} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="What should I focus on this year?" />
      </div>

      <button className="btn btn-primary" onClick={cast} disabled={loading}>
        {loading ? 'Casting…' : 'Cast my chart'}
      </button>
      {error && <p className="form-error" style={{ marginTop: 14 }}>{error}</p>}

      {reading && (
        <div style={{ marginTop: 30 }}>
          <ChartResult chart={reading.result} />
          <ReportFlow readingId={reading.id} />
        </div>
      )}
    </>
  );
}
